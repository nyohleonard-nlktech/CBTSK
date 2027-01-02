-- Student management: classes, timetable, attendance, marks, results and school fees.
--
-- Contents
--   1. New columns and tables
--   2. Who may use a class
--   3. Classes: create, fill, assign lecturers
--   4. Timetable
--   5. Attendance
--   6. Marks and results
--   7. Students
--   8. School fees
--   9. Staff roles (lecturers join the list)
--  10. Access
--
-- A class (course_offerings) is one course, taught to one programme on one campus in one semester.
-- Its results move: open -> submitted (by the lecturer) -> published (by the registrar).
-- Marks can change only while results are open.

-- ---------------------------------------------------------------------------
-- 1. New columns and tables
-- ---------------------------------------------------------------------------

alter table public.students add column study_year integer not null default 1 check (study_year between 1 and 8);
create unique index academic_years_one_active on public.academic_years(status) where status='active';

alter table public.course_offerings
  add column campus_id uuid not null references public.campuses(id),
  add column study_year integer not null default 1 check (study_year between 1 and 8),
  add column results_status text not null default 'open' check (results_status in ('open','submitted','published')),
  add column results_note text,
  add constraint course_offerings_term check (term in ('1','2')),
  drop constraint course_offerings_course_id_academic_year_id_programme_id_te_key,
  add constraint course_offerings_once unique (course_id,academic_year_id,programme_id,campus_id,term,section);

create index timetable_events_time on public.timetable_events(starts_at);
create index class_enrolments_student on public.class_enrolments(student_id);
alter table public.attendance_sessions add column timetable_event_id uuid unique references public.timetable_events(id) on delete set null;
create index attendance_sessions_class on public.attendance_sessions(offering_id);
create index grades_student on public.grades(student_id);

-- The seminary's own scale. While it is empty, results show marks out of 100 without letters.
create table public.grade_bands(
  id uuid primary key default gen_random_uuid(),
  letter text not null unique check (length(letter) between 1 and 5),
  minimum numeric(5,2) not null unique check (minimum between 0 and 100),
  points numeric(4,2) not null check (points between 0 and 10),
  passed boolean not null default true
);

-- What a group of students is asked to pay. Charging it gives each of them an invoice.
create table public.school_fees(
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id),
  programme_id uuid not null references public.programmes(id),
  study_year integer check (study_year between 1 and 8),
  label text not null check (length(trim(label)) between 1 and 100),
  amount_minor bigint not null check (amount_minor>=100),
  due_on date
);
comment on column public.school_fees.study_year is 'Empty means every year of the programme.';

alter table public.invoices
  add column school_fee_id uuid references public.school_fees(id),
  add column label text,
  add column due_on date;
create unique index invoices_one_per_school_fee on public.invoices(school_fee_id,student_user_id) where status<>'void';
create index invoices_student on public.invoices(student_user_id);

alter table public.announcements
  alter column slug set default gen_random_uuid()::text,
  add column audience text not null default 'everyone' check (audience in ('everyone','students','lecturers'));

-- The letter as it was on the day of publishing. Changing the scale later must not rewrite old results.
alter table public.class_enrolments add column letter text,add column points numeric(4,2),add column passed boolean;

alter table public.grade_bands enable row level security;
alter table public.school_fees enable row level security;

do $$
declare name text;
begin
  foreach name in array array['academic_years','courses','announcements','grade_bands','school_fees'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function app_private.audit_list_change()', name);
  end loop;
end $$;

-- Marks are sensitive: every later change keeps the old value and the person who changed it.
create or replace function app_private.audit_mark_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.audit('mark.'||lower(tg_op),tg_table_name,old.id::text,null,jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new)));
  return null;
end $$;
create trigger audit_mark_change after update or delete on public.grades for each row execute function app_private.audit_mark_change();
create trigger audit_mark_change after update or delete on public.assessment_components for each row execute function app_private.audit_mark_change();

-- Students who were charged earlier must not end up with a different fee from newcomers.
create or replace function app_private.protect_charged_fee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.amount_minor,new.programme_id,new.study_year,new.academic_year_id) is distinct from (old.amount_minor,old.programme_id,old.study_year,old.academic_year_id)
    and exists(select 1 from public.invoices where school_fee_id=old.id) then
    raise exception 'Students were already charged this fee. Add a new fee instead.' using errcode='22023';
  end if;
  return new;
end $$;
create trigger protect_charged_fee before update on public.school_fees for each row execute function app_private.protect_charged_fee();

-- ---------------------------------------------------------------------------
-- 2. Who may use a class
-- ---------------------------------------------------------------------------

create or replace function app_private.queue_person_email(p_user_id text,p_template text,p_payload jsonb)
returns void language sql security definer set search_path = '' as $$
  select app_private.queue_email(email,p_template,p_payload||jsonb_build_object('name',coalesce(nullif(first_name,''),display_name)))
    from public.user_profiles where user_id=p_user_id;
$$;

-- Returns the class, locked, when the caller teaches it or is admissions staff. Nobody manages a class they attend.
create or replace function app_private.require_class(p_offering_id uuid)
returns public.course_offerings language plpgsql security definer set search_path = '' as $$
declare class public.course_offerings;
begin
  if not (app_private.is_staff() or app_private.teaches(p_offering_id)) then
    raise exception 'Class not available' using errcode='42501';
  end if;
  if app_private.attends(p_offering_id) then raise exception 'You cannot manage a class that you attend' using errcode='22023'; end if;
  select * into class from public.course_offerings where id=p_offering_id for update;
  if class.id is null then raise exception 'Class not found' using errcode='22023'; end if;
  return class;
end $$;

create or replace function app_private.lecturer_names(p_offering_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select string_agg(person.display_name,', ' order by person.display_name)
    from public.lecturer_assignments assigned join public.user_profiles person on person.user_id=assigned.lecturer_user_id
    where assigned.offering_id=p_offering_id;
$$;

-- Lessons are checked when they are added. This checks again when the people of a class change.
create or replace function app_private.require_no_clash(p_offering_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare clash record;
begin
  perform pg_advisory_xact_lock(hashtext('timetable'));
  select course.code,mine.starts_at into clash
    from public.timetable_events mine
    join public.timetable_events lesson on lesson.id<>mine.id and lesson.starts_at<mine.ends_at and lesson.ends_at>mine.starts_at
    join public.course_offerings other on other.id=lesson.offering_id
    join public.courses course on course.id=other.course_id
    where mine.offering_id=p_offering_id and mine.ends_at>now() and (other.id=p_offering_id
      or exists(select 1 from public.lecturer_assignments a join public.lecturer_assignments b using(lecturer_user_id)
        where a.offering_id=other.id and b.offering_id=p_offering_id)
      or exists(select 1 from public.class_enrolments a join public.class_enrolments b using(student_id)
        where a.offering_id=other.id and b.offering_id=p_offering_id and a.status='enrolled' and b.status='enrolled'))
    order by mine.starts_at limit 1;
  if found then
    raise exception 'The timetable would clash with % on %',clash.code,to_char(clash.starts_at at time zone 'Africa/Douala','FMDD FMMonth') using errcode='22023';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Classes
-- ---------------------------------------------------------------------------

-- The classes the caller has to do with: staff see all, lecturers what they teach, students what they attend.
-- p_view narrows it for people with two roles: 'teaching', 'attending' or empty.
create or replace function public.list_classes(p_academic_year_id uuid default null,p_view text default null)
returns table(id uuid,course_code text,course_title text,credits numeric,academic_year_id uuid,academic_year text,term text,section text,
  study_year integer,programme_id uuid,programme text,campus_id uuid,campus text,lecturers text,student_count bigint,sessions_held bigint,
  results_status text,results_note text)
language sql stable security definer set search_path = '' as $$
  select class.id,course.code,course.title,course.credits,year.id,year.label,class.term,class.section,
    class.study_year,programme.id,programme.name,campus.id,campus.name,app_private.lecturer_names(class.id),
    (select count(*) from public.class_enrolments where offering_id=class.id and status<>'dropped'),
    (select count(*) from public.attendance_sessions where offering_id=class.id),
    class.results_status,case when app_private.is_staff() or app_private.teaches(class.id) then class.results_note end
  from public.course_offerings class
  join public.courses course on course.id=class.course_id
  join public.academic_years year on year.id=class.academic_year_id
  join public.programmes programme on programme.id=class.programme_id
  join public.campuses campus on campus.id=class.campus_id
  where (p_academic_year_id is null or class.academic_year_id=p_academic_year_id)
    and case p_view
      when 'teaching' then app_private.teaches(class.id)
      when 'attending' then app_private.attends(class.id)
      else app_private.is_staff() or app_private.teaches(class.id) or app_private.attends(class.id) end
  order by year.code desc,class.term,class.study_year,course.code,campus.name,class.section;
$$;

create or replace function public.admin_create_class(p_course_id uuid,p_academic_year_id uuid,p_programme_id uuid,p_campus_id uuid,
  p_term text,p_study_year integer,p_section text default 'A')
returns uuid language plpgsql security definer set search_path = '' as $$
declare created uuid;
begin
  perform app_private.require_staff();
  if exists(select 1 from public.course_offerings where course_id=p_course_id and academic_year_id=p_academic_year_id
    and programme_id=p_programme_id and campus_id=p_campus_id and term=p_term and section=upper(trim(p_section))) then
    raise exception 'This class already exists. Use another group letter for a second group.' using errcode='22023';
  end if;
  insert into public.course_offerings(course_id,academic_year_id,programme_id,campus_id,term,study_year,section)
    values(p_course_id,p_academic_year_id,p_programme_id,p_campus_id,p_term,p_study_year,upper(trim(p_section))) returning id into created;
  perform app_private.audit('class.create','course_offering',created::text);
  return created;
end $$;

-- A class with attendance or marks is part of somebody's record, so it stays.
create or replace function public.admin_delete_class(p_offering_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  if exists(select 1 from public.attendance_sessions where offering_id=p_offering_id)
    or exists(select 1 from public.grades grade join public.assessment_components part on part.id=grade.assessment_id where part.offering_id=p_offering_id)
    or exists(select 1 from public.result_publications where offering_id=p_offering_id) then
    raise exception 'This class has attendance or marks, so it cannot be deleted' using errcode='22023';
  end if;
  delete from public.timetable_events where offering_id=p_offering_id;
  delete from public.assessment_components where offering_id=p_offering_id;
  delete from public.course_offerings where id=p_offering_id;
  perform app_private.audit('class.delete','course_offering',p_offering_id::text);
end $$;

create or replace function public.admin_list_lecturers()
returns table(user_id text,display_name text,email text) language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  return query select person.user_id,person.display_name,person.email from public.user_role_assignments assigned
    join public.user_profiles person on person.user_id=assigned.user_id where assigned.role_code='lecturer' order by person.display_name;
end $$;

create or replace function public.admin_set_class_lecturers(p_offering_id uuid,p_user_ids text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  if exists(select 1 from unnest(p_user_ids) as chosen(user_id) where not exists(
    select 1 from public.user_role_assignments where user_id=chosen.user_id and role_code='lecturer')) then
    raise exception 'Only a person with the lecturer role can teach a class' using errcode='22023';
  end if;
  delete from public.lecturer_assignments where offering_id=p_offering_id and lecturer_user_id<>all(p_user_ids);
  insert into public.lecturer_assignments(offering_id,lecturer_user_id,assigned_by)
    select p_offering_id,chosen.user_id,auth.user_id() from unnest(p_user_ids) as chosen(user_id) on conflict do nothing;
  perform app_private.require_no_clash(p_offering_id);
  perform app_private.audit('class.lecturers','course_offering',p_offering_id::text,null,jsonb_build_object('lecturers',p_user_ids));
end $$;

-- Adds every active student of the same programme, campus and year. Returns how many were added.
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
      and study_year=class.study_year and status='active' on conflict do nothing;
  get diagnostics added = row_count;
  perform app_private.require_no_clash(class.id);
  perform app_private.audit('class.fill','course_offering',class.id::text,null,jsonb_build_object('added',added));
  return added;
end $$;

create or replace function public.admin_set_class_student(p_offering_id uuid,p_matricule text,p_enrolled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings;
  student uuid;
begin
  perform app_private.require_staff();
  class := app_private.require_class(p_offering_id);
  if class.results_status<>'open' then raise exception 'The results of this class are already submitted' using errcode='22023'; end if;
  select id into student from public.students where matricule=upper(trim(p_matricule));
  if student is null then raise exception 'No student has this matricule' using errcode='22023'; end if;
  insert into public.class_enrolments(offering_id,student_id,status) values(class.id,student,case when p_enrolled then 'enrolled' else 'dropped' end)
    on conflict(offering_id,student_id) do update set status=excluded.status;
  perform app_private.require_no_clash(class.id);
  perform app_private.audit('class.student','course_offering',class.id::text,null,jsonb_build_object('student',student,'enrolled',p_enrolled));
end $$;

-- The class list with attendance and marks so far. For the lecturer and for staff.
create or replace function public.class_roster(p_offering_id uuid)
returns table(student_id uuid,display_name text,matricule text,attended bigint,missed bigint,mark numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app_private.is_staff() or app_private.teaches(p_offering_id)) then raise exception 'Class not available' using errcode='42501'; end if;
  return query
    select student.id,person.display_name,student.matricule,
      (select count(*) from public.attendance_records record join public.attendance_sessions held on held.id=record.session_id
        where held.offering_id=p_offering_id and record.student_id=student.id and record.status in ('present','late')),
      (select count(*) from public.attendance_records record join public.attendance_sessions held on held.id=record.session_id
        where held.offering_id=p_offering_id and record.student_id=student.id and record.status='absent'),
      app_private.class_mark(p_offering_id,student.id)
    from public.class_enrolments enrolment
    join public.students student on student.id=enrolment.student_id
    join public.user_profiles person on person.user_id=student.user_id
    where enrolment.offering_id=p_offering_id and enrolment.status<>'dropped'
    order by person.display_name,student.matricule;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Timetable
-- ---------------------------------------------------------------------------

create or replace function public.list_timetable(p_from timestamptz,p_to timestamptz,p_offering_id uuid default null,p_view text default null)
returns table(id uuid,offering_id uuid,course_code text,course_title text,programme text,campus text,study_year integer,section text,
  lecturers text,starts_at timestamptz,ends_at timestamptz,venue text,attendance_session_id uuid)
language sql stable security definer set search_path = '' as $$
  select lesson.id,class.id,course.code,course.title,programme.name,campus.name,class.study_year,class.section,
    app_private.lecturer_names(class.id),lesson.starts_at,lesson.ends_at,lesson.venue,
    (select held.id from public.attendance_sessions held where held.timetable_event_id=lesson.id)
  from public.timetable_events lesson
  join public.course_offerings class on class.id=lesson.offering_id
  join public.courses course on course.id=class.course_id
  join public.programmes programme on programme.id=class.programme_id
  join public.campuses campus on campus.id=class.campus_id
  where lesson.starts_at<p_to and lesson.ends_at>p_from and (p_offering_id is null or class.id=p_offering_id)
    and case p_view
      when 'teaching' then app_private.teaches(class.id)
      when 'attending' then app_private.attends(class.id)
      else app_private.is_staff() or app_private.teaches(class.id) or app_private.attends(class.id) end
  order by lesson.starts_at,course.code;
$$;

-- Adds a lesson, repeated every week up to p_until. Refuses a clash of room, lecturer or student group.
create or replace function public.admin_add_lessons(p_offering_id uuid,p_starts_at timestamptz,p_ends_at timestamptz,p_venue text,p_until date default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings;
  week integer := 0;
  lesson_start timestamptz := p_starts_at;
  lesson_end timestamptz := p_ends_at;
  clash record;
begin
  perform app_private.require_staff();
  class := app_private.require_class(p_offering_id);
  if p_ends_at<=p_starts_at or p_ends_at>p_starts_at+interval '12 hours' then
    raise exception 'The lesson must end after it starts, on the same day' using errcode='22023';
  end if;
  if nullif(trim(p_venue),'') is null then raise exception 'Enter the room' using errcode='22023'; end if;
  if p_until>p_starts_at::date+370 then raise exception 'Lessons can repeat for up to one year' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('timetable')); -- Two people cannot book the same room at once.
  loop
    select course.code,lesson.starts_at,
      case when lower(trim(lesson.venue))=lower(trim(p_venue)) and other.campus_id=class.campus_id then 'the room'
        when exists(select 1 from public.lecturer_assignments a join public.lecturer_assignments b on b.lecturer_user_id=a.lecturer_user_id
          where a.offering_id=other.id and b.offering_id=class.id) then 'the lecturer'
        else 'the students' end as taken
      into clash
      from public.timetable_events lesson
      join public.course_offerings other on other.id=lesson.offering_id
      join public.courses course on course.id=other.course_id
      where lesson.starts_at<lesson_end and lesson.ends_at>lesson_start and (
        (lower(trim(lesson.venue))=lower(trim(p_venue)) and other.campus_id=class.campus_id)
        or exists(select 1 from public.lecturer_assignments a join public.lecturer_assignments b on b.lecturer_user_id=a.lecturer_user_id
          where a.offering_id=other.id and b.offering_id=class.id)
        or exists(select 1 from public.class_enrolments a join public.class_enrolments b on b.student_id=a.student_id
          where a.offering_id=other.id and b.offering_id=class.id and a.status='enrolled' and b.status='enrolled'))
      limit 1;
    if found then
      raise exception '% already has % on % at this time',clash.code,clash.taken,to_char(clash.starts_at at time zone 'Africa/Douala','FMDD FMMonth') using errcode='22023';
    end if;
    insert into public.timetable_events(offering_id,starts_at,ends_at,venue) values(class.id,lesson_start,lesson_end,trim(p_venue));
    week := week+1;
    lesson_start := p_starts_at+week*interval '7 days';
    lesson_end := p_ends_at+week*interval '7 days';
    exit when p_until is null or (lesson_start at time zone 'Africa/Douala')::date>p_until;
  end loop;
  perform app_private.require_no_clash(class.id);
  return week;
end $$;

-- Removes one lesson, or with p_following also the later lessons of the class at the same weekly time.
create or replace function public.admin_delete_lesson(p_lesson_id uuid,p_following boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  first_lesson public.timetable_events;
  removed integer;
begin
  perform app_private.require_staff();
  select * into first_lesson from public.timetable_events where id=p_lesson_id;
  delete from public.timetable_events lesson where lesson.id=p_lesson_id or (p_following and lesson.offering_id=first_lesson.offering_id
    and lesson.starts_at>first_lesson.starts_at and mod(extract(epoch from lesson.starts_at-first_lesson.starts_at)::bigint,604800)=0);
  get diagnostics removed = row_count;
  return removed;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Attendance
-- ---------------------------------------------------------------------------

-- Saves one register. p_records is {"<student id>":"present"|"late"|"absent"|"excused"} and must name every student.
-- p_lesson_id takes the time from the timetable; without it, p_held_at is used.
create or replace function public.save_attendance(p_offering_id uuid,p_session_id uuid,p_lesson_id uuid,p_held_at timestamptz,p_topic text,p_records jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings := app_private.require_class(p_offering_id);
  held timestamptz := p_held_at;
  session uuid := p_session_id;
begin
  if class.results_status='published' then raise exception 'The results are published, so attendance is closed' using errcode='22023'; end if;
  if p_lesson_id is not null then
    select starts_at into held from public.timetable_events where id=p_lesson_id and offering_id=class.id;
    select id into session from public.attendance_sessions where timetable_event_id=p_lesson_id;
  end if;
  if held is null then raise exception 'Choose when the lesson was held' using errcode='22023'; end if;
  if held>now()+interval '15 minutes' then raise exception 'Attendance opens when the lesson starts' using errcode='22023'; end if;
  if exists(select 1 from public.class_enrolments where offering_id=class.id and status='enrolled' and not (p_records ? student_id::text))
    or exists(select 1 from jsonb_each_text(p_records) entry where entry.value not in ('present','late','absent','excused')
      or not exists(select 1 from public.class_enrolments where offering_id=class.id and student_id::text=entry.key and status<>'dropped')) then
    raise exception 'Mark every student in the class' using errcode='22023';
  end if;
  if session is null then
    insert into public.attendance_sessions(offering_id,held_at,topic,recorded_by,timetable_event_id)
      values(class.id,held,nullif(trim(p_topic),''),auth.user_id(),p_lesson_id) returning id into session;
  else
    update public.attendance_sessions set held_at=held,topic=nullif(trim(p_topic),''),recorded_by=auth.user_id()
      where id=session and offering_id=class.id;
    if not found then raise exception 'Register not found' using errcode='22023'; end if;
  end if;
  insert into public.attendance_records(session_id,student_id,status) select session,entry.key::uuid,entry.value from jsonb_each_text(p_records) entry
    on conflict(session_id,student_id) do update set status=excluded.status;
  return session;
end $$;

-- One student's attendance in each class. For the student and for staff.
create or replace function public.student_attendance(p_student_id uuid)
returns table(offering_id uuid,course_code text,course_title text,academic_year text,term text,present bigint,late bigint,absent bigint,excused bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app_private.is_staff() or app_private.is_self_student(p_student_id)) then raise exception 'Student not available' using errcode='42501'; end if;
  return query
    select class.id,course.code,course.title,year.label,class.term,
      count(*) filter (where record.status='present'),count(*) filter (where record.status='late'),
      count(*) filter (where record.status='absent'),count(*) filter (where record.status='excused')
    from public.class_enrolments enrolment
    join public.course_offerings class on class.id=enrolment.offering_id
    join public.courses course on course.id=class.course_id
    join public.academic_years year on year.id=class.academic_year_id
    left join public.attendance_sessions held on held.offering_id=class.id
    left join public.attendance_records record on record.session_id=held.id and record.student_id=enrolment.student_id
    where enrolment.student_id=p_student_id and enrolment.status<>'dropped'
    group by class.id,course.code,course.title,year.label,year.code,class.term
    order by year.code desc,class.term,course.code;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Marks and results
-- ---------------------------------------------------------------------------

-- The mark out of 100: each test counts by its weight. Empty until there is at least one score.
create or replace function app_private.class_mark(p_offering_id uuid,p_student_id uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select round(sum(grade.score/part.max_score*part.weight),2)
    from public.assessment_components part join public.grades grade on grade.assessment_id=part.id
    where part.offering_id=p_offering_id and grade.student_id=p_student_id;
$$;

create or replace function app_private.require_open_results(p_class public.course_offerings)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_class.results_status='submitted' then raise exception 'The results are with the registrar. Ask for them to be returned if something must change.' using errcode='22023'; end if;
  if p_class.results_status='published' then raise exception 'The results are published' using errcode='22023'; end if;
end $$;

-- Adds or changes a test or exam. The weights of a class may not pass 100.
create or replace function public.save_assessment(p_offering_id uuid,p_assessment_id uuid,p_name text,p_weight numeric,p_max_score numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings := app_private.require_class(p_offering_id);
  saved uuid := p_assessment_id;
begin
  perform app_private.require_open_results(class);
  if nullif(trim(p_name),'') is null then raise exception 'Enter a name, for example Test 1' using errcode='22023'; end if;
  if p_weight is null or p_weight<=0 or p_max_score is null or p_max_score<=0 then raise exception 'The weight and the highest score must be more than 0' using errcode='22023'; end if;
  if p_weight+coalesce((select sum(weight) from public.assessment_components where offering_id=class.id and id is distinct from p_assessment_id),0)>100 then
    raise exception 'The weights of this class would pass 100 percent' using errcode='22023';
  end if;
  if exists(select 1 from public.grades where assessment_id=p_assessment_id and score>p_max_score) then
    raise exception 'A student already has a higher score than this' using errcode='22023';
  end if;
  if exists(select 1 from public.assessment_components where offering_id=class.id and lower(name)=lower(trim(p_name)) and id is distinct from p_assessment_id) then
    raise exception 'This class already has a test with this name' using errcode='22023';
  end if;
  if saved is null then
    insert into public.assessment_components(offering_id,name,weight,max_score) values(class.id,trim(p_name),p_weight,p_max_score) returning id into saved;
  else
    update public.assessment_components set name=trim(p_name),weight=p_weight,max_score=p_max_score where id=saved and offering_id=class.id;
    if not found then raise exception 'Test not found' using errcode='22023'; end if;
  end if;
  return saved;
end $$;

create or replace function public.delete_assessment(p_assessment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare class public.course_offerings := app_private.require_class((select offering_id from public.assessment_components where id=p_assessment_id));
begin
  perform app_private.require_open_results(class);
  -- Scores of students who left the class cannot be cleared by hand, so they go with the test.
  delete from public.grades grade where grade.assessment_id=p_assessment_id and exists(
    select 1 from public.class_enrolments where offering_id=class.id and student_id=grade.student_id and status='dropped');
  if exists(select 1 from public.grades where assessment_id=p_assessment_id) then
    raise exception 'Clear the scores of this test before you delete it' using errcode='22023';
  end if;
  delete from public.assessment_components where id=p_assessment_id;
end $$;

-- Saves the scores of one test. p_scores is {"<student id>": 14.5}; null clears a score. Students not named keep theirs.
create or replace function public.save_scores(p_assessment_id uuid,p_scores jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  test public.assessment_components;
  class public.course_offerings;
begin
  select * into test from public.assessment_components where id=p_assessment_id;
  class := app_private.require_class(test.offering_id);
  perform app_private.require_open_results(class);
  if exists(select 1 from jsonb_each(p_scores) entry where jsonb_typeof(entry.value) not in ('number','null')
    or not exists(select 1 from public.class_enrolments where offering_id=class.id and student_id::text=entry.key and status<>'dropped')) then
    raise exception 'The scores do not match the class list. Reload the page.' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_each_text(p_scores) entry where entry.value::numeric not between 0 and test.max_score) then
    raise exception 'Each score must be between 0 and %',trim_scale(test.max_score) using errcode='22023';
  end if;
  delete from public.grades grade using jsonb_each_text(p_scores) entry
    where grade.assessment_id=test.id and grade.student_id::text=entry.key and entry.value is null;
  insert into public.grades(assessment_id,student_id,score,entered_by)
    select test.id,entry.key::uuid,entry.value::numeric,auth.user_id() from jsonb_each_text(p_scores) entry where entry.value is not null
    on conflict(assessment_id,student_id) do update set score=excluded.score,entered_by=excluded.entered_by,entered_at=now()
      where public.grades.score<>excluded.score;
end $$;

-- The lecturer hands the results to the registrar. Every student needs every score; enter 0 for work not done.
create or replace function public.submit_results(p_offering_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings := app_private.require_class(p_offering_id);
  missing integer;
begin
  perform app_private.require_open_results(class);
  if coalesce((select sum(weight) from public.assessment_components where offering_id=class.id),0)<>100 then
    raise exception 'The weights of the tests must add up to 100 percent' using errcode='22023';
  end if;
  select count(*) into missing from public.class_enrolments enrolment cross join public.assessment_components part
    where enrolment.offering_id=class.id and enrolment.status='enrolled' and part.offering_id=class.id
      and not exists(select 1 from public.grades where assessment_id=part.id and student_id=enrolment.student_id);
  if missing>0 then raise exception '% scores are missing. Enter 0 for work that was not done.',missing using errcode='22023'; end if;
  if not exists(select 1 from public.class_enrolments where offering_id=class.id and status='enrolled') then
    raise exception 'This class has no students' using errcode='22023';
  end if;
  update public.course_offerings set results_status='submitted',results_note=null where id=class.id;
  perform app_private.audit('results.submit','course_offering',class.id::text);
end $$;

create or replace function public.admin_publish_results(p_offering_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  class public.course_offerings;
  course text;
begin
  perform app_private.require_staff();
  class := app_private.require_class(p_offering_id);
  if class.results_status<>'submitted' then raise exception 'The lecturer has not submitted these results yet' using errcode='22023'; end if;
  update public.course_offerings set results_status='published',results_note=null where id=class.id;
  insert into public.result_publications(offering_id,published_by) values(class.id,auth.user_id());
  update public.class_enrolments enrolment set status='completed',(letter,points,passed)=(
      select band.letter,band.points,band.passed from public.grade_bands band
      where band.minimum<=app_private.class_mark(class.id,enrolment.student_id) order by band.minimum desc limit 1)
    where offering_id=class.id and status='enrolled';
  select code||' '||title into course from public.courses where id=class.course_id;
  perform app_private.queue_person_email(student.user_id,'results_published',jsonb_build_object('course',course))
    from public.class_enrolments enrolment join public.students student on student.id=enrolment.student_id
    where enrolment.offering_id=class.id and enrolment.status='completed';
  perform app_private.audit('results.publish','course_offering',class.id::text);
end $$;

-- Sends results back to the lecturer. Published results disappear from the students' pages until they are published again.
create or replace function public.admin_return_results(p_offering_id uuid,p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare class public.course_offerings;
begin
  perform app_private.require_staff();
  class := app_private.require_class(p_offering_id);
  if class.results_status='open' then raise exception 'These results are already with the lecturer' using errcode='22023'; end if;
  if nullif(trim(p_note),'') is null then raise exception 'Say what must change' using errcode='22023'; end if;
  update public.course_offerings set results_status='open',results_note=trim(p_note) where id=class.id;
  update public.result_publications set status='retracted' where offering_id=class.id and status='published';
  update public.class_enrolments set status='enrolled' where offering_id=class.id and status='completed';
  perform app_private.audit('results.return','course_offering',class.id::text,p_note,jsonb_build_object('from',class.results_status));
end $$;

-- Published results of one student, newest year first. For the student and for staff.
create or replace function public.student_results(p_student_id uuid)
returns table(offering_id uuid,academic_year text,term text,course_code text,course_title text,credits numeric,mark numeric,letter text,points numeric,passed boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app_private.is_staff() or app_private.is_self_student(p_student_id)) then raise exception 'Student not available' using errcode='42501'; end if;
  return query
    select class.id,year.label,class.term,course.code,course.title,course.credits,app_private.class_mark(class.id,enrolment.student_id),
      enrolment.letter,enrolment.points,enrolment.passed
    from public.class_enrolments enrolment
    join public.course_offerings class on class.id=enrolment.offering_id
    join public.courses course on course.id=class.course_id
    join public.academic_years year on year.id=class.academic_year_id
    where enrolment.student_id=p_student_id and enrolment.status='completed' and class.results_status='published'
    order by year.code desc,class.term,course.code;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Students
-- ---------------------------------------------------------------------------

create or replace function app_private.student_balance(p_user_id text)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(invoice.amount_due_minor-coalesce((select sum(amount_minor) from public.payments
      where invoice_id=invoice.id and status='succeeded'),0)),0)::bigint
    from public.invoices invoice where invoice.student_user_id=p_user_id and invoice.status<>'void';
$$;

-- Without an id: the caller's own record, or nothing if they are not a student.
create or replace function public.student_profile(p_student_id uuid default null)
returns table(id uuid,user_id text,display_name text,email text,phone text,matricule text,programme_id uuid,programme text,campus_id uuid,campus text,
  study_year integer,status text,enrolled_on date,application_id uuid,balance bigint)
language sql stable security definer set search_path = '' as $$
  select student.id,student.user_id,person.display_name,person.email,person.phone,student.matricule,programme.id,programme.name,campus.id,campus.name,
    student.study_year,student.status,student.enrolled_on,student.source_application_id,app_private.student_balance(student.user_id)
  from public.students student
  join public.user_profiles person on person.user_id=student.user_id
  join public.programmes programme on programme.id=student.programme_id
  join public.campuses campus on campus.id=student.campus_id
  where case when p_student_id is null then student.user_id=auth.user_id()
    else student.id=p_student_id and (student.user_id=auth.user_id() or app_private.is_finance()) end;
$$;

create or replace function public.admin_list_students(p_search text default '',p_programme_id uuid default null,p_status text default null,
  p_owing boolean default false,p_limit integer default 25,p_offset integer default 0)
returns table(id uuid,display_name text,matricule text,programme text,campus text,study_year integer,status text,balance bigint,total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare term text := lower(trim(coalesce(p_search,'')));
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  return query
    select student.id,person.display_name,student.matricule,programme.name,campus.name,student.study_year,student.status,account.balance,count(*) over()
    from public.students student
    join public.user_profiles person on person.user_id=student.user_id
    join public.programmes programme on programme.id=student.programme_id
    join public.campuses campus on campus.id=student.campus_id
    cross join lateral (select app_private.student_balance(student.user_id) as balance) account
    where (p_programme_id is null or student.programme_id=p_programme_id) and (p_status is null or student.status=p_status)
      and (not p_owing or account.balance>0)
      and (term='' or position(term in lower(concat_ws(' ',person.display_name,person.email,student.matricule)))>0)
    order by person.display_name,student.matricule
    limit least(greatest(p_limit,1),100) offset greatest(p_offset,0);
end $$;

create or replace function public.admin_update_student(p_student_id uuid,p_study_year integer,p_status text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare student public.students;
begin
  perform app_private.require_staff();
  select * into student from public.students where id=p_student_id for update;
  if student.id is null then raise exception 'Student not found' using errcode='22023'; end if;
  if p_status not in ('active','deferred','withdrawn','completed','graduated') or p_study_year not between 1 and 8 then
    raise exception 'Choose a valid year and status' using errcode='22023';
  end if;
  if p_status<>student.status then
    if nullif(trim(p_reason),'') is null then raise exception 'Give a reason for the new status' using errcode='22023'; end if;
    insert into public.student_status_history(student_id,old_status,new_status,changed_by,reason) values(student.id,student.status,p_status,auth.user_id(),trim(p_reason));
  end if;
  update public.students set study_year=p_study_year,status=p_status where id=student.id;
  -- Someone who left must not hold up the results of a class.
  if p_status in ('withdrawn','deferred') then
    update public.class_enrolments set status='dropped' where student_id=student.id and status='enrolled'
      and offering_id in (select id from public.course_offerings where results_status='open');
  end if;
  perform app_private.audit('student.update','student',student.id::text,p_reason,
    jsonb_build_object('from_year',student.study_year,'to_year',p_study_year,'from',student.status,'to',p_status));
end $$;

-- ---------------------------------------------------------------------------
-- 8. School fees
-- ---------------------------------------------------------------------------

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

create or replace function public.admin_void_charge(p_invoice_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'Give a reason' using errcode='22023'; end if;
  perform 1 from public.invoices where id=p_invoice_id and student_user_id is not null for update;
  if not found then raise exception 'Charge not found' using errcode='22023'; end if;
  if exists(select 1 from public.payments where invoice_id=p_invoice_id and status in ('succeeded','pending')) then
    raise exception 'This charge already has a payment' using errcode='22023';
  end if;
  update public.invoices set status='void' where id=p_invoice_id;
  perform app_private.audit('school_fee.void','invoice',p_invoice_id::text,p_reason);
end $$;

-- Starts a payment of part or all of a school fee. The website's server calls it after checking who asks.
create or replace function app_private.begin_school_payment(p_invoice_id uuid,p_amount bigint,p_provider text)
returns public.payments language plpgsql security definer set search_path = '' as $$
declare
  invoice public.invoices;
  remaining bigint;
  payment public.payments;
begin
  select * into invoice from public.invoices where id=p_invoice_id and student_user_id is not null for update;
  if invoice.id is null or invoice.status='void' then raise exception 'Charge not found' using errcode='22023'; end if;
  remaining := invoice.amount_due_minor-coalesce((select sum(amount_minor) from public.payments where invoice_id=invoice.id and status='succeeded'),0);
  if remaining<=0 then raise exception 'This fee is already paid' using errcode='22023'; end if;
  if p_amount is null or p_amount<100 and p_amount<>remaining or p_amount>remaining then
    raise exception 'Enter an amount between 100 and % CFA',remaining using errcode='22023';
  end if;
  insert into public.payments(invoice_id,provider,amount_minor,currency) values(invoice.id,p_provider,p_amount,invoice.currency) returning * into payment;
  return payment;
end $$;

-- Records money that did not come through the website: cash or bank ('bursary'), or a scholarship ('scholarship').
create or replace function public.admin_record_school_payment(p_invoice_id uuid,p_amount bigint,p_method text,p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments;
  reference text := p_method||':'||upper(trim(p_reference));
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  if p_method not in ('bursary','scholarship') then raise exception 'Choose how the money came' using errcode='22023'; end if;
  if nullif(trim(p_reference),'') is null then raise exception 'Enter the receipt or reference number' using errcode='22023'; end if;
  if exists(select 1 from public.payments where provider_reference=reference) then
    raise exception 'This number is already recorded' using errcode='22023';
  end if;
  -- An unfinished online payment gives way. If it still arrives, it is recorded and shows as credit.
  update public.payments set status='failed',updated_at=now() where invoice_id=p_invoice_id and status='pending';
  payment := app_private.begin_school_payment(p_invoice_id,p_amount,p_method);
  update public.payments set provider_reference=reference where id=payment.id;
  perform app_private.settle_payment(payment.id,true,payment.amount_minor,payment.currency::text,reference);
end $$;

-- Corrects a payment that staff entered by mistake. Money that came online is never cancelled here; it is refunded at the provider.
create or replace function public.admin_cancel_school_payment(p_payment_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments;
  invoice public.invoices;
  received bigint;
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'Give a reason' using errcode='22023'; end if;
  select * into payment from public.payments where id=p_payment_id and status='succeeded' and provider in ('bursary','scholarship') for update;
  select * into invoice from public.invoices where id=payment.invoice_id and student_user_id is not null for update;
  if invoice.id is null then raise exception 'Only a school fee payment entered by staff can be cancelled' using errcode='22023'; end if;
  -- The number is freed, so the right entry can use it again.
  update public.payments set status='cancelled',provider_reference=provider_reference||':cancelled:'||id,updated_at=now() where id=payment.id;
  select coalesce(sum(amount_minor),0) into received from public.payments where invoice_id=invoice.id and status='succeeded';
  update public.invoices set status=case when received>=amount_due_minor then 'paid' when received>0 then 'partially_paid' else 'open' end where id=invoice.id;
  perform app_private.audit('payment.cancel','payment',payment.id::text,p_reason,jsonb_build_object('amount',payment.amount_minor,'reference',payment.provider_reference));
end $$;

-- School fees can be paid in parts, so their invoices follow the total received.
create or replace function app_private.settle_school_payment(p_payment public.payments,p_amount bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  invoice public.invoices;
  received bigint;
begin
  select * into invoice from public.invoices where id=p_payment.invoice_id for update;
  if p_amount<>p_payment.amount_minor or invoice.status='void' then
    update public.payments set status='cancelled',updated_at=now() where id=p_payment.id;
    perform app_private.audit('payment.mismatch','payment',p_payment.id::text,null,jsonb_build_object('received',p_amount,'expected',p_payment.amount_minor));
    return 'mismatch';
  end if;
  update public.payments set status='succeeded',updated_at=now() where id=p_payment.id;
  select sum(amount_minor) into received from public.payments where invoice_id=invoice.id and status='succeeded';
  update public.invoices set status=case when received>=invoice.amount_due_minor then 'paid' else 'partially_paid' end where id=invoice.id;
  perform app_private.audit(case when received>invoice.amount_due_minor then 'payment.overpaid' else 'payment.received' end,'payment',p_payment.id::text,null,
    jsonb_build_object('amount',p_amount,'provider',p_payment.provider));
  perform app_private.queue_person_email(invoice.student_user_id,'school_payment_received',jsonb_build_object('amount',p_amount,'label',invoice.label,
    'invoice',invoice.invoice_number,'remaining',greatest(invoice.amount_due_minor-received,0)));
  return 'paid';
end $$;

-- The same function as before, with one new line that hands school fees to settle_school_payment().
create or replace function app_private.settle_payment(p_payment_id uuid,p_succeeded boolean,p_amount bigint,p_currency text,p_event_id text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments;
  invoice public.invoices;
begin
  select * into payment from public.payments where id=p_payment_id for update;
  if payment.id is null then raise exception 'Payment not found' using errcode='P0002'; end if;
  insert into public.payment_events(payment_id,provider_event_id,event_type,payload,processed_at)
    values(payment.id,p_event_id,case when p_succeeded then 'succeeded' else 'failed' end,jsonb_build_object('amount',p_amount,'currency',p_currency),now())
    on conflict(provider_event_id) do nothing;
  if payment.status='succeeded' then return 'paid'; end if;
  if not p_succeeded then
    update public.payments set status='failed',updated_at=now() where id=payment.id;
    return 'failed';
  end if;

  select * into invoice from public.invoices where id=payment.invoice_id for update;
  if invoice.student_user_id is not null then return app_private.settle_school_payment(payment,p_amount); end if;
  if p_amount<>payment.amount_minor or p_currency<>payment.currency::text or payment.amount_minor<invoice.amount_due_minor or invoice.status='void' then
    -- Close it, so staff can record the right amount once they have checked with the provider.
    update public.payments set status='cancelled',updated_at=now() where id=payment.id;
    perform app_private.audit('payment.mismatch','payment',payment.id::text,null,jsonb_build_object('received',p_amount,'due',invoice.amount_due_minor));
    return 'mismatch';
  end if;
  -- The fee was already paid another way. Keep the record, so staff can see it and give the money back.
  if invoice.status='paid' then
    update public.payments set status='succeeded',updated_at=now() where id=payment.id;
    perform app_private.audit('payment.duplicate','payment',payment.id::text,null,jsonb_build_object('amount',p_amount,'provider',payment.provider));
    return 'paid';
  end if;
  update public.payments set status='succeeded',updated_at=now() where id=payment.id;
  update public.invoices set status='paid' where id=invoice.id;
  insert into public.application_step_progress(application_id,step_key,status) values(invoice.application_id,'payment','complete')
    on conflict(application_id,step_key) do update set status='complete',updated_at=now();
  perform app_private.audit('payment.received','payment',payment.id::text,null,jsonb_build_object('amount',p_amount,'provider',payment.provider));
  perform app_private.queue_applicant_email(invoice.application_id,'payment_received',
    jsonb_build_object('amount',payment.amount_minor,'currency',payment.currency,'invoice',invoice.invoice_number));
  return 'paid';
end $$;

-- ---------------------------------------------------------------------------
-- 9. Staff roles
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_staff()
returns table(email text,display_name text,role_code text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.has_role('admin') then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query select person.email,person.display_name,assigned.role_code
    from public.user_role_assignments assigned join public.user_profiles person on person.user_id=assigned.user_id
    where assigned.role_code in ('registrar','finance','admin','lecturer') order by person.display_name,assigned.role_code;
end $$;

create or replace function public.admin_set_staff_role(p_email text,p_role text,p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare person neon_auth."user";
begin
  if not app_private.has_role('admin') then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_role not in ('registrar','finance','admin','lecturer') then raise exception 'Unknown staff role' using errcode='22023'; end if;
  select * into person from neon_auth."user" where lower(email)=lower(trim(p_email));
  if person.id is null then raise exception 'Nobody has an account with this email. Ask them to create one first.' using errcode='22023'; end if;
  if not person."emailVerified" then raise exception 'This person has not confirmed their email yet' using errcode='22023'; end if;
  if not p_enabled and p_role='admin' and person.id::text=auth.user_id() then
    raise exception 'You cannot remove your own administrator access' using errcode='22023';
  end if;
  insert into public.user_profiles(user_id,email,display_name) values(person.id::text,person.email,person.name) on conflict do nothing;
  if p_enabled then
    insert into public.user_role_assignments(user_id,role_code,assigned_by) values(person.id::text,p_role,auth.user_id()) on conflict do nothing;
  else
    delete from public.user_role_assignments where user_id=person.id::text and role_code=p_role;
    -- A former lecturer must not keep access to class lists and marks.
    if p_role='lecturer' then delete from public.lecturer_assignments where lecturer_user_id=person.id::text; end if;
  end if;
  perform app_private.audit(case when p_enabled then 'staff.grant' else 'staff.revoke' end,'user',person.id::text,null,jsonb_build_object('role',p_role));
end $$;

-- ---------------------------------------------------------------------------
-- 10. Access
-- ---------------------------------------------------------------------------

revoke all on all functions in schema app_private from public, anonymous;
revoke all on public.grade_bands,public.school_fees from public, anonymous, authenticated;
do $$
declare name text;
begin
  -- These tables now change only through the functions above, which check every rule.
  foreach name in array array['course_offerings','lecturer_assignments','class_enrolments','timetable_events','attendance_sessions',
    'attendance_records','assessment_components','grades','result_publications'] loop
    execute format('revoke insert,update,delete on public.%I from authenticated', name);
  end loop;
  foreach name in array array['list_classes(uuid,text)','admin_create_class(uuid,uuid,uuid,uuid,text,integer,text)','admin_delete_class(uuid)',
    'admin_list_lecturers()','admin_set_class_lecturers(uuid,text[])','admin_fill_class(uuid)','admin_set_class_student(uuid,text,boolean)','class_roster(uuid)',
    'list_timetable(timestamptz,timestamptz,uuid,text)','admin_add_lessons(uuid,timestamptz,timestamptz,text,date)','admin_delete_lesson(uuid,boolean)',
    'save_attendance(uuid,uuid,uuid,timestamptz,text,jsonb)','student_attendance(uuid)','save_assessment(uuid,uuid,text,numeric,numeric)',
    'delete_assessment(uuid)','save_scores(uuid,jsonb)','submit_results(uuid)','admin_publish_results(uuid)','admin_return_results(uuid,text)',
    'student_results(uuid)','student_profile(uuid)','admin_list_students(text,uuid,text,boolean,integer,integer)',
    'admin_update_student(uuid,integer,text,text)','admin_charge_school_fee(uuid)','admin_void_charge(uuid,text)',
    'admin_record_school_payment(uuid,bigint,text,text)','admin_cancel_school_payment(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anonymous', name);
    execute format('grant execute on function public.%s to authenticated', name);
  end loop;
end $$;
-- The registrar's note is for the lecturer, so students may read every column except that one.
revoke select on public.course_offerings from authenticated;
grant select(id,course_id,academic_year_id,programme_id,campus_id,term,section,study_year,results_status) on public.course_offerings to authenticated;

drop policy manage_staff on public.course_offerings;
drop policy manage_staff on public.lecturer_assignments;
drop policy manage_staff on public.class_enrolments;
drop policy manage_staff on public.timetable_events;
drop policy manage_staff on public.attendance_sessions;
drop policy manage_staff on public.attendance_records;
drop policy manage_staff on public.assessment_components;
drop policy manage_staff on public.grades;
drop policy manage_staff on public.result_publications;
drop policy record_attendance on public.attendance_sessions;
drop policy record_attendance on public.attendance_records;
drop policy enter_grades on public.grades;

-- The numbers behind a published result, with drafts hidden while the registrar has them back.
drop policy read_published_grade on public.grades;
create policy read_published_grade on public.grades for select to authenticated using (app_private.is_staff()
  or exists(select 1 from public.assessment_components part where part.id=assessment_id and app_private.teaches(part.offering_id))
  or (app_private.is_self_student(student_id) and exists(select 1 from public.assessment_components part
    join public.course_offerings class on class.id=part.offering_id and class.results_status='published' where part.id=assessment_id)));

grant select on public.grade_bands,public.school_fees to authenticated;
grant insert,update,delete on public.grade_bands to authenticated;
grant insert,update on public.school_fees to authenticated;
create policy read_all on public.grade_bands for select to authenticated using (true);
create policy manage_staff on public.grade_bands for all to authenticated using (app_private.is_staff()) with check (app_private.is_staff());
create policy manage_finance on public.school_fees for all to authenticated using (app_private.is_finance()) with check (app_private.is_finance());

drop policy read_published on public.announcements;
create policy read_published on public.announcements for select to authenticated using (app_private.is_staff() or (status='published' and published_at<=now()
  and (audience='everyone' or (audience='students' and app_private.has_role('student')) or (audience='lecturers' and app_private.has_role('lecturer')))));

-- Finance needs the list of years to set school fees; everyone else sees the current one and those of their own classes.
drop policy read_active on public.academic_years;
create policy read_active on public.academic_years for select to authenticated using (status<>'planned' or app_private.is_finance());
