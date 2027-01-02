-- School calendars with their own months, semesters with credit limits, and course registration by students.
--
-- Contents
--   1. Calendars and semesters
--   2. Which calendar a person follows
--   3. Classes and fees follow the calendar
--   4. Course registration
--   5. Access
--
-- A calendar is a rhythm of the school, such as "Regular, August to May" or "Summer, June to September".
-- Each academic year belongs to one calendar, and every calendar can have one current year.

-- ---------------------------------------------------------------------------
-- 1. Calendars and semesters
-- ---------------------------------------------------------------------------

create table public.study_calendars(
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60),
  start_month integer not null check (start_month between 1 and 12),
  end_month integer not null check (end_month between 1 and 12),
  description text,
  open_to_applicants boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.study_calendars is 'When people study. Staff can rename the first one and add others.';
insert into public.study_calendars(name,start_month,end_month) values('Regular',8,5);

create or replace function app_private.default_calendar()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.study_calendars order by created_at,id limit 1;
$$;

alter table public.academic_years add column calendar_id uuid references public.study_calendars(id);
alter table public.students add column calendar_id uuid references public.study_calendars(id);
alter table public.applications add column calendar_id uuid references public.study_calendars(id);
update public.academic_years set calendar_id=app_private.default_calendar();
update public.students set calendar_id=app_private.default_calendar();
alter table public.academic_years alter column calendar_id set not null, alter column calendar_id set default app_private.default_calendar();
alter table public.students alter column calendar_id set not null;
drop index public.academic_years_one_active;
create unique index academic_years_one_active on public.academic_years(calendar_id) where status='active';

alter table public.course_offerings drop constraint course_offerings_term, add constraint course_offerings_term check (term in ('1','2','3'));

create table public.academic_terms(
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id),
  term text not null check (term in ('1','2','3')),
  starts_on date,
  ends_on date,
  registration_opens_on date,
  registration_closes_on date,
  min_credits numeric(4,1) check (min_credits>=0),
  max_credits numeric(4,1) not null check (max_credits>0),
  needs_approval boolean not null default true,
  unique(academic_year_id,term),
  constraint academic_terms_dates check (ends_on is null or starts_on is null or ends_on>starts_on),
  constraint academic_terms_registration check (registration_closes_on is null or registration_opens_on is null or registration_closes_on>=registration_opens_on),
  constraint academic_terms_credits check (min_credits is null or min_credits<=max_credits)
);

-- ---------------------------------------------------------------------------
-- 2. Which calendar a person follows
-- ---------------------------------------------------------------------------

-- A new student keeps the calendar chosen in the application. Without one, the first calendar counts.
create or replace function app_private.set_student_calendar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.calendar_id := coalesce(new.calendar_id,
    (select calendar_id from public.applications where id=new.source_application_id),app_private.default_calendar());
  return new;
end $$;
create trigger set_student_calendar before insert on public.students for each row execute function app_private.set_student_calendar();

-- The programme choice stays as it was. The calendar is asked for only when there is something to choose.
alter function app_private.save_course_choice(public.applications,jsonb) rename to save_programme_choice;
create or replace function app_private.save_course_choice(p_app public.applications,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  chosen uuid := nullif(p_data->>'calendar_id','')::uuid;
  choices uuid[] := array(select id from public.study_calendars where open_to_applicants order by created_at,id);
begin
  if chosen is null and cardinality(choices)=1 then chosen := choices[1]; end if;
  if chosen is null and cardinality(choices)>1 then raise exception 'Choose when you want to study' using errcode='22023'; end if;
  if chosen is not null and not (chosen=any(choices)) and chosen is distinct from p_app.calendar_id then
    raise exception 'Choose a study period that is open' using errcode='22023';
  end if;
  perform app_private.save_programme_choice(p_app,p_data);
  update public.applications set calendar_id=chosen where id=p_app.id;
end $$;

create or replace function public.admin_set_student_calendar(p_student_id uuid,p_calendar_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare earlier uuid;
begin
  perform app_private.require_staff();
  if not exists(select 1 from public.study_calendars where id=p_calendar_id) then raise exception 'Choose a school calendar' using errcode='22023'; end if;
  select calendar_id into earlier from public.students where id=p_student_id for update;
  if not found then raise exception 'Student not found' using errcode='22023'; end if;
  update public.students set calendar_id=p_calendar_id where id=p_student_id;
  perform app_private.audit('student.calendar','student',p_student_id::text,null,jsonb_build_object('from',earlier,'to',p_calendar_id));
end $$;

-- The same function as before, with the calendar as one more answer.
alter function public.admin_add_student(text,text,text,text,text,uuid,uuid,integer,date) set schema app_private;
create or replace function public.admin_add_student(p_first_name text,p_last_name text,p_email text,p_phone text,p_matricule text,
  p_programme_id uuid,p_campus_id uuid,p_study_year integer,p_enrolled_on date,p_calendar_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare student uuid;
begin
  student := app_private.admin_add_student(p_first_name,p_last_name,p_email,p_phone,p_matricule,p_programme_id,p_campus_id,p_study_year,p_enrolled_on);
  if p_calendar_id is not null then perform public.admin_set_student_calendar(student,p_calendar_id); end if;
  return student;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Classes and fees follow the calendar
-- ---------------------------------------------------------------------------

-- Adds every active student of the same programme, campus, year and calendar. Returns how many were added.
create or replace function public.admin_fill_class(p_offering_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings;
  added integer;
begin
  perform app_private.require_staff();
  class := app_private.require_class(p_offering_id);
  if class.results_status<>'open' then raise exception 'The results of this class are already submitted' using errcode='22023'; end if;
  insert into public.class_enrolments(offering_id,student_id)
    select class.id,id from public.students where programme_id=class.programme_id and campus_id=class.campus_id
      and study_year=class.study_year and status='active'
      and calendar_id=(select calendar_id from public.academic_years where id=class.academic_year_id) on conflict do nothing;
  get diagnostics added = row_count;
  perform app_private.require_no_clash(class.id);
  perform app_private.audit('class.fill','course_offering',class.id::text,null,jsonb_build_object('added',added));
  return added;
end $$;

-- Gives each active student of the group an invoice. Safe to repeat: newcomers are added, nobody is charged twice.
create or replace function public.admin_charge_school_fee(p_school_fee_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  fee public.school_fees;
  student record;
  charged integer := 0;
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  select * into fee from public.school_fees where id=p_school_fee_id for update;
  if fee.id is null then raise exception 'Fee not found' using errcode='22023'; end if;
  for student in select user_id from public.students where programme_id=fee.programme_id and status='active'
      and (fee.study_year is null or study_year=fee.study_year)
      and calendar_id=(select calendar_id from public.academic_years where id=fee.academic_year_id)
      -- A cancelled charge was a decision about one student, so it is not repeated.
      and not exists(select 1 from public.invoices where school_fee_id=fee.id and student_user_id=students.user_id) loop
    insert into public.invoices(student_user_id,school_fee_id,label,due_on,invoice_number,amount_due_minor,currency)
      values(student.user_id,fee.id,fee.label,fee.due_on,
        'INV-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.invoice_number_seq')::text,6,'0'),fee.amount_minor,'XAF');
    perform app_private.queue_person_email(student.user_id,'school_fee_charged',
      jsonb_build_object('label',fee.label,'amount',fee.amount_minor,'due_on',fee.due_on));
    charged := charged+1;
  end loop;
  perform app_private.audit('school_fee.charge','school_fee',fee.id::text,null,jsonb_build_object('students',charged));
  return charged;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Course registration
-- ---------------------------------------------------------------------------
-- A registration is the student's full list of classes for one semester:
--   submitted -> approved (the classes are added) or returned with a note.
-- While registration is open the student may send a changed list, which is approved again.

create table public.course_registrations(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  term_id uuid not null references public.academic_terms(id),
  status text not null default 'submitted' check (status in ('submitted','approved','returned')),
  note text,
  submitted_at timestamptz not null default now(),
  decided_by text references public.user_profiles(user_id),
  decided_at timestamptz,
  unique(student_id,term_id)
);
create table public.course_registration_items(
  registration_id uuid not null references public.course_registrations(id) on delete cascade,
  offering_id uuid not null references public.course_offerings(id) on delete cascade,
  primary key(registration_id,offering_id)
);
create index course_registrations_term on public.course_registrations(term_id,status);

create or replace function app_private.registration_is_open(p_term public.academic_terms)
returns boolean language sql stable set search_path = '' as $$
  select p_term.registration_opens_on is not null and p_term.registration_closes_on is not null
    and (now() at time zone 'Africa/Douala')::date between p_term.registration_opens_on and p_term.registration_closes_on;
$$;

-- The semesters of the caller's own calendar, newest first, with the state of their registration.
create or replace function public.my_registration_terms()
returns table(term_id uuid,academic_year text,term text,starts_on date,ends_on date,registration_opens_on date,registration_closes_on date,
  min_credits numeric,max_credits numeric,needs_approval boolean,is_open boolean,status text,note text,submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select item.id,year.label,item.term,item.starts_on,item.ends_on,item.registration_opens_on,item.registration_closes_on,
    item.min_credits,item.max_credits,item.needs_approval,app_private.registration_is_open(item) and student.status='active',
    registration.status,registration.note,registration.submitted_at
  from public.students student
  join public.academic_years year on year.calendar_id=student.calendar_id and year.status<>'closed'
  join public.academic_terms item on item.academic_year_id=year.id
  left join public.course_registrations registration on registration.term_id=item.id and registration.student_id=student.id
  where student.user_id=auth.user_id()
  order by year.code desc,item.term;
$$;

-- What the caller can choose in one semester. locked: the results are already with the registrar, so the class stays.
create or replace function public.registration_classes(p_term_id uuid)
returns table(offering_id uuid,course_code text,course_title text,credits numeric,study_year integer,section text,lecturers text,lesson_times text,
  selected boolean,locked boolean,passed_before boolean)
language sql stable security definer set search_path = '' as $$
  select class.id,course.code,course.title,course.credits,class.study_year,class.section,app_private.lecturer_names(class.id),
    (select string_agg(slot.words,', ' order by slot.day,slot.words) from (
      select distinct extract(isodow from starts_at at time zone 'Africa/Douala') as day,
        to_char(starts_at at time zone 'Africa/Douala','FMDay HH24:MI')||' to '||to_char(ends_at at time zone 'Africa/Douala','HH24:MI') as words
      from public.timetable_events where timetable_events.offering_id=class.id) slot),
    case when registration.id is null then enrolment.status is not null
      else exists(select 1 from public.course_registration_items chosen where chosen.registration_id=registration.id and chosen.offering_id=class.id)
        or (enrolment.status is not null and class.results_status<>'open') end,
    class.results_status<>'open',
    exists(select 1 from public.class_enrolments earlier join public.course_offerings other on other.id=earlier.offering_id
      where earlier.student_id=student.id and other.course_id=class.course_id and other.id<>class.id and earlier.status='completed' and earlier.passed)
  from public.students student
  join public.academic_terms item on item.id=p_term_id
  join public.academic_years year on year.id=item.academic_year_id and year.calendar_id=student.calendar_id
  join public.course_offerings class on class.academic_year_id=year.id and class.term=item.term
  join public.courses course on course.id=class.course_id
  left join public.class_enrolments enrolment on enrolment.offering_id=class.id and enrolment.student_id=student.id and enrolment.status<>'dropped'
  left join public.course_registrations registration on registration.term_id=item.id and registration.student_id=student.id
  where student.user_id=auth.user_id()
    and (enrolment.status is not null or (class.programme_id=student.programme_id and class.campus_id=student.campus_id and class.results_status='open'))
  order by class.study_year,course.code,class.section;
$$;

-- Makes the class lists match an approved registration.
create or replace function app_private.apply_registration(p_registration_id uuid,p_decided_by text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  registration public.course_registrations;
  item public.academic_terms;
  class record;
begin
  select * into registration from public.course_registrations where id=p_registration_id for update;
  select * into item from public.academic_terms where id=registration.term_id;
  update public.class_enrolments enrolment set status='dropped' from public.course_offerings offering
    where offering.id=enrolment.offering_id and enrolment.student_id=registration.student_id and enrolment.status='enrolled'
      and offering.academic_year_id=item.academic_year_id and offering.term=item.term and offering.results_status='open'
      and not exists(select 1 from public.course_registration_items chosen where chosen.registration_id=registration.id and chosen.offering_id=offering.id);
  for class in select offering.id from public.course_registration_items chosen join public.course_offerings offering on offering.id=chosen.offering_id
      where chosen.registration_id=registration.id and offering.results_status='open' order by offering.id loop
    insert into public.class_enrolments(offering_id,student_id) values(class.id,registration.student_id)
      on conflict(offering_id,student_id) do update set status='enrolled' where public.class_enrolments.status='dropped';
    perform app_private.require_no_clash(class.id);
  end loop;
  update public.course_registrations set status='approved',note=null,decided_by=p_decided_by,decided_at=now() where id=registration.id;
end $$;

create or replace function public.submit_registration(p_term_id uuid,p_offering_ids uuid[])
returns text language plpgsql security definer set search_path = '' as $$
declare
  student public.students;
  item public.academic_terms;
  registration uuid;
  total numeric;
  clash record;
begin
  select * into student from public.students where user_id=auth.user_id() for update;
  if student.id is null then raise exception 'Only a student can register' using errcode='42501'; end if;
  if student.status<>'active' then raise exception 'Only an active student can register. Contact the Registrar.' using errcode='22023'; end if;
  select term.* into item from public.academic_terms term join public.academic_years year on year.id=term.academic_year_id
    where term.id=p_term_id and year.calendar_id=student.calendar_id and year.status<>'closed';
  if item.id is null then raise exception 'Semester not found' using errcode='22023'; end if;
  if not app_private.registration_is_open(item) then raise exception 'Registration for this semester is not open' using errcode='22023'; end if;
  if coalesce(cardinality(p_offering_ids),0)=0 then raise exception 'Choose at least one course' using errcode='22023'; end if;
  if exists(select 1 from unnest(p_offering_ids) as chosen(id) where not exists(select 1 from public.registration_classes(p_term_id) allowed where allowed.offering_id=chosen.id)) then
    raise exception 'A course you chose is no longer offered. Reload the page.' using errcode='22023';
  end if;
  if exists(select 1 from public.registration_classes(p_term_id) kept where kept.locked and not (kept.offering_id=any(p_offering_ids))) then
    raise exception 'You cannot remove a course whose results are already sent' using errcode='22023';
  end if;
  if (select count(*)<>count(distinct course_id) from public.course_offerings where id=any(p_offering_ids)) then
    raise exception 'You chose the same course twice. Keep one group.' using errcode='22023';
  end if;
  select coalesce(sum(course.credits),0) into total from public.course_offerings class join public.courses course on course.id=class.course_id where class.id=any(p_offering_ids);
  if total>item.max_credits then
    raise exception 'You chose % credits. The most for this semester is %.',trim_scale(total),trim_scale(item.max_credits) using errcode='22023';
  end if;
  if total<coalesce(item.min_credits,0) then
    raise exception 'You chose % credits. The least for this semester is %.',trim_scale(total),trim_scale(item.min_credits) using errcode='22023';
  end if;
  select one.code as first_code,two.code as second_code into clash
    from public.timetable_events a join public.timetable_events b on a.offering_id<b.offering_id and a.starts_at<b.ends_at and b.starts_at<a.ends_at
    join public.course_offerings x on x.id=a.offering_id join public.courses one on one.id=x.course_id
    join public.course_offerings y on y.id=b.offering_id join public.courses two on two.id=y.course_id
    where a.offering_id=any(p_offering_ids) and b.offering_id=any(p_offering_ids) limit 1;
  if found then raise exception '% and % are taught at the same time',clash.first_code,clash.second_code using errcode='22023'; end if;

  insert into public.course_registrations(student_id,term_id) values(student.id,item.id)
    on conflict(student_id,term_id) do update set status='submitted',note=null,submitted_at=now(),decided_by=null,decided_at=null returning id into registration;
  delete from public.course_registration_items where registration_id=registration;
  insert into public.course_registration_items(registration_id,offering_id) select distinct registration,chosen.id from unnest(p_offering_ids) as chosen(id);
  perform app_private.audit('registration.submit','course_registration',registration::text,null,jsonb_build_object('credits',total));
  if item.needs_approval then return 'submitted'; end if;
  perform app_private.apply_registration(registration,null);
  return 'approved';
end $$;

create or replace function app_private.term_name(p_term_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select 'Semester '||item.term||', '||year.label from public.academic_terms item join public.academic_years year on year.id=item.academic_year_id where item.id=p_term_id;
$$;

create or replace function public.admin_decide_registration(p_registration_id uuid,p_approve boolean,p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare registration public.course_registrations;
begin
  perform app_private.require_staff();
  select * into registration from public.course_registrations where id=p_registration_id for update;
  if registration.id is null then raise exception 'Registration not found' using errcode='22023'; end if;
  if registration.status<>'submitted' then raise exception 'This registration was already decided' using errcode='22023'; end if;
  if p_approve then
    perform app_private.apply_registration(registration.id,auth.user_id());
  else
    if nullif(trim(p_note),'') is null then raise exception 'Say what must change' using errcode='22023'; end if;
    update public.course_registrations set status='returned',note=trim(p_note),decided_by=auth.user_id(),decided_at=now() where id=registration.id;
  end if;
  perform app_private.audit(case when p_approve then 'registration.approve' else 'registration.return' end,'course_registration',registration.id::text,p_note);
  perform app_private.queue_person_email((select user_id from public.students where id=registration.student_id),
    case when p_approve then 'registration_approved' else 'registration_returned' end,
    jsonb_build_object('semester',app_private.term_name(registration.term_id),'note',nullif(trim(p_note),'')));
end $$;

-- Approves everyone who is waiting. One that cannot be approved, for example because of a clash, stays waiting.
create or replace function public.admin_approve_registrations(p_term_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  waiting uuid;
  approved integer := 0;
begin
  perform app_private.require_staff();
  for waiting in select id from public.course_registrations where term_id=p_term_id and status='submitted' order by submitted_at loop
    begin
      perform public.admin_decide_registration(waiting,true);
      approved := approved+1;
    exception when sqlstate '22023' then null;
    end;
  end loop;
  return approved;
end $$;

create or replace function public.admin_list_registrations(p_term_id uuid)
returns table(id uuid,student_id uuid,display_name text,matricule text,programme text,study_year integer,status text,note text,submitted_at timestamptz,credits numeric,courses text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  return query
    select registration.id,student.id,person.display_name,student.matricule,programme.name,student.study_year,registration.status,registration.note,registration.submitted_at,
      (select coalesce(sum(course.credits),0) from public.course_registration_items chosen join public.course_offerings class on class.id=chosen.offering_id
        join public.courses course on course.id=class.course_id where chosen.registration_id=registration.id),
      array(select course.code||' '||course.title||case when class.section<>'A' then ', group '||class.section else '' end
        from public.course_registration_items chosen join public.course_offerings class on class.id=chosen.offering_id
        join public.courses course on course.id=class.course_id where chosen.registration_id=registration.id order by course.code)
    from public.course_registrations registration
    join public.students student on student.id=registration.student_id
    join public.user_profiles person on person.user_id=student.user_id
    join public.programmes programme on programme.id=student.programme_id
    where registration.term_id=p_term_id order by registration.submitted_at;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Access
-- ---------------------------------------------------------------------------

do $$
declare name text;
begin
  foreach name in array array['study_calendars','academic_terms','course_registrations','course_registration_items'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anonymous, authenticated', name);
    execute format('grant select on public.%I to authenticated', name);
  end loop;
  foreach name in array array['study_calendars','academic_terms'] loop
    execute format('grant insert,update on public.%I to authenticated', name);
    execute format('create policy read_all on public.%I for select to authenticated using (true)', name);
    execute format('create policy manage_staff on public.%I for all to authenticated using (app_private.is_staff()) with check (app_private.is_staff())', name);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function app_private.audit_list_change()', name);
  end loop;
end $$;
create policy read_own_or_staff on public.course_registrations for select to authenticated using (app_private.is_staff() or app_private.is_self_student(student_id));
create policy read_own_or_staff on public.course_registration_items for select to authenticated
  using (exists(select 1 from public.course_registrations where id=registration_id));

revoke all on function app_private.set_student_calendar(),app_private.save_course_choice(public.applications,jsonb),app_private.save_programme_choice(public.applications,jsonb),
  app_private.registration_is_open(public.academic_terms),app_private.apply_registration(uuid,text),app_private.term_name(uuid),app_private.default_calendar(),
  app_private.admin_add_student(text,text,text,text,text,uuid,uuid,integer,date) from public, anonymous, authenticated;
-- New academic years use it as the starting value of their calendar.
grant execute on function app_private.default_calendar() to authenticated;
do $$
declare name text;
begin
  foreach name in array array['admin_set_student_calendar(uuid,uuid)','admin_add_student(text,text,text,text,text,uuid,uuid,integer,date,uuid)','my_registration_terms()',
    'registration_classes(uuid)','submit_registration(uuid,uuid[])','admin_decide_registration(uuid,boolean,text)','admin_approve_registrations(uuid)','admin_list_registrations(uuid)'] loop
    execute format('revoke all on function public.%s from public, anonymous', name);
    execute format('grant execute on function public.%s to authenticated', name);
  end loop;
end $$;
