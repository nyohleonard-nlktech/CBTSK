-- Students who joined before the website, moving a year group up, and cleaner staff accounts.
--
-- A student who has never signed in has a profile whose user_id starts with 'pending:'. Classes, marks and
-- fees work for them at once. When someone confirms the same email address and signs in,
-- claim_student_record() moves the record to that account.

alter table public.students alter column source_application_id drop not null;
comment on column public.students.source_application_id is 'Empty for students who joined before online applications.';

-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

-- Everyone who signs up gets a draft application. For staff and existing students it is only clutter in the queue.
-- A draft with any answer, file or invoice is kept.
create or replace function app_private.drop_empty_draft(p_user_id text)
returns void language sql security definer set search_path = '' as $$
  delete from public.applications app where app.applicant_user_id=p_user_id and app.status='draft' and app.programme_id is null
    and not exists(select 1 from public.application_step_progress where application_id=app.id)
    and not exists(select 1 from public.application_documents where application_id=app.id)
    and not exists(select 1 from public.invoices where application_id=app.id)
    and not exists(select 1 from public.students where source_application_id=app.id)
    and not exists(select 1 from public.entrance_exam_results where application_id=app.id)
    and not exists(select 1 from public.application_reviews where application_id=app.id);
$$;

create or replace function app_private.confirmed_account(p_email text)
returns text language sql stable security definer set search_path = '' as $$
  select id::text from neon_auth."user" where lower(email)=lower(trim(p_email)) and "emailVerified" limit 1;
$$;

create or replace function app_private.require_new_student(p_user_id text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists(select 1 from public.students where user_id=p_user_id) then
    raise exception 'This person is already a student' using errcode='22023';
  end if;
  if exists(select 1 from public.applications where applicant_user_id=p_user_id
    and status in ('submitted','under_review','awaiting_information','admitted','waitlisted')) then
    raise exception 'This person has an application. Admit and enrol them on their application page.' using errcode='22023';
  end if;
end $$;

-- Moves a waiting student record to the account of its owner.
create or replace function app_private.link_student(p_pending_id text,p_user_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_profiles(user_id,email,display_name,first_name,last_name,phone)
    select p_user_id,person.email,waiting.display_name,waiting.first_name,waiting.last_name,waiting.phone
      from public.user_profiles waiting join neon_auth."user" person on person.id::text=p_user_id where waiting.user_id=p_pending_id
    on conflict(user_id) do update set display_name=excluded.display_name,first_name=excluded.first_name,last_name=excluded.last_name,
      phone=coalesce(excluded.phone,public.user_profiles.phone),updated_at=now();
  update public.students set user_id=p_user_id where user_id=p_pending_id;
  update public.invoices set student_user_id=p_user_id where student_user_id=p_pending_id;
  insert into public.user_role_assignments(user_id,role_code) values(p_user_id,'student') on conflict do nothing;
  delete from public.user_profiles where user_id=p_pending_id;
  perform app_private.drop_empty_draft(p_user_id);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Students who joined before the website
-- ---------------------------------------------------------------------------

create or replace function public.admin_add_student(p_first_name text,p_last_name text,p_email text,p_phone text,p_matricule text,
  p_programme_id uuid,p_campus_id uuid,p_study_year integer,p_enrolled_on date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(trim(p_email));
  number text := upper(trim(p_matricule));
  person text;
  student uuid;
begin
  perform app_private.require_staff();
  if nullif(trim(p_first_name),'') is null or nullif(trim(p_last_name),'') is null then raise exception 'Enter the first and last name' using errcode='22023'; end if;
  if address is null or address !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address' using errcode='22023'; end if;
  if number is null or number !~ '^[A-Z0-9][A-Z0-9/.-]{4,39}$' then raise exception 'Enter a valid matricule' using errcode='22023'; end if;
  if p_study_year is null or p_study_year not between 1 and 8 then raise exception 'Choose a valid year of study' using errcode='22023'; end if;
  if p_enrolled_on is null or p_enrolled_on>current_date then raise exception 'The day they joined cannot be in the future' using errcode='22023'; end if;
  if not exists(select 1 from public.programmes where id=p_programme_id) or not exists(select 1 from public.campuses where id=p_campus_id) then
    raise exception 'Choose a programme and a campus' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('student_email:'||address));
  if exists(select 1 from public.students where matricule=number)
    or exists(select 1 from public.audit_events where action='student.matricule' and metadata->>'from'=number) then
    raise exception 'This matricule belongs to another student' using errcode='22023';
  end if;
  if exists(select 1 from public.user_profiles where user_id like 'pending:%' and lower(email)=address) then
    raise exception 'This person is already a student' using errcode='22023';
  end if;

  person := app_private.confirmed_account(address);
  if person is not null then
    perform app_private.require_new_student(person);
    perform app_private.drop_empty_draft(person);
  else
    person := 'pending:'||gen_random_uuid();
  end if;
  insert into public.user_profiles(user_id,email,display_name,first_name,last_name,phone)
    values(person,address,trim(p_first_name)||' '||trim(p_last_name),trim(p_first_name),trim(p_last_name),nullif(trim(p_phone),''))
    on conflict(user_id) do update set display_name=excluded.display_name,first_name=excluded.first_name,last_name=excluded.last_name,
      phone=coalesce(excluded.phone,public.user_profiles.phone),updated_at=now();
  insert into public.students(user_id,matricule,programme_id,campus_id,study_year,admitted_on,enrolled_on)
    values(person,number,p_programme_id,p_campus_id,p_study_year,p_enrolled_on,p_enrolled_on) returning id into student;
  insert into public.student_status_history(student_id,new_status,changed_by,reason) values(student,'active',auth.user_id(),'Joined before online applications');
  insert into public.user_role_assignments(user_id,role_code,assigned_by) values(person,'student',auth.user_id()) on conflict do nothing;
  perform app_private.audit('student.add','student',student::text,null,jsonb_build_object('matricule',number));
  perform app_private.queue_person_email(person,'student_added',jsonb_build_object('matricule',number,'email',address));
  return student;
end $$;

-- Runs at every sign-in. True when a waiting student record now belongs to the caller.
create or replace function public.claim_student_record()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  person neon_auth."user";
  waiting text;
begin
  select * into person from neon_auth."user" where id::text=auth.user_id() and "emailVerified";
  if person.id is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext('student_email:'||lower(person.email)));
  select user_id into waiting from public.user_profiles where user_id like 'pending:%' and lower(email)=lower(person.email);
  if waiting is null or exists(select 1 from public.students where user_id=person.id::text) then return false; end if;
  perform app_private.link_student(waiting,person.id::text);
  perform app_private.audit('student.claim','user',person.id::text);
  return true;
end $$;

create or replace function public.admin_change_student_email(p_student_id uuid,p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(trim(p_email));
  waiting text;
  number text;
  account text;
begin
  perform app_private.require_staff();
  if address is null or address !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('student_email:'||address));
  select user_id,matricule into waiting,number from public.students where id=p_student_id for update;
  if waiting is null then raise exception 'Student not found' using errcode='22023'; end if;
  if waiting not like 'pending:%' then raise exception 'This student already uses the account, so the address can no longer change here' using errcode='22023'; end if;
  if exists(select 1 from public.user_profiles where user_id like 'pending:%' and user_id<>waiting and lower(email)=address) then
    raise exception 'This address belongs to another student' using errcode='22023';
  end if;
  account := app_private.confirmed_account(address);
  if account is not null then perform app_private.require_new_student(account); end if;
  update public.user_profiles set email=address,updated_at=now() where user_id=waiting;
  if account is not null then perform app_private.link_student(waiting,account); end if;
  perform app_private.audit('student.email','student',p_student_id::text);
  perform app_private.queue_person_email(coalesce(account,waiting),'student_added',jsonb_build_object('matricule',number,'email',address));
end $$;

create or replace function public.admin_correct_student_matricule(p_student_id uuid,p_matricule text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  student public.students;
  number text := upper(trim(p_matricule));
begin
  perform app_private.require_staff();
  if nullif(trim(p_reason),'') is null then raise exception 'A reason is required' using errcode='22023'; end if;
  if number is null or number !~ '^[A-Z0-9][A-Z0-9/.-]{4,39}$' then raise exception 'Enter a valid matricule' using errcode='22023'; end if;
  select * into student from public.students where id=p_student_id for update;
  if student.id is null then raise exception 'Student not found' using errcode='22023'; end if;
  -- A number that once belonged to somebody else must keep pointing to that person.
  if exists(select 1 from public.students where matricule=number and id<>student.id)
    or exists(select 1 from public.audit_events where action='student.matricule' and metadata->>'from'=number and entity_id<>student.id::text)
  then raise exception 'This matricule belongs to another student' using errcode='22023'; end if;
  update public.students set matricule=number where id=student.id;
  perform app_private.audit('student.matricule','student',student.id::text,p_reason,jsonb_build_object('from',student.matricule,'to',number));
end $$;

-- ---------------------------------------------------------------------------
-- 3. Moving a year group up
-- ---------------------------------------------------------------------------

-- Only students who are still in p_from_year move, so repeating the action is safe. Returns how many moved.
create or replace function public.admin_move_students_up(p_student_ids uuid[],p_from_year integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare moved integer;
begin
  perform app_private.require_staff();
  if p_from_year is null or p_from_year not between 1 and 7 then raise exception 'Choose a valid year of study' using errcode='22023'; end if;
  with changed as (
    update public.students set study_year=p_from_year+1 where id=any(p_student_ids) and study_year=p_from_year and status='active' returning id
  ), recorded as (
    select app_private.audit('student.update','student',id::text,null,jsonb_build_object('from_year',p_from_year,'to_year',p_from_year+1)) from changed
  )
  select count(*) into moved from recorded;
  return moved;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Staff roles: the same function as before, and a new member of staff loses an unused draft application
-- ---------------------------------------------------------------------------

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
    perform app_private.drop_empty_draft(person.id::text);
  else
    delete from public.user_role_assignments where user_id=person.id::text and role_code=p_role;
    -- A former lecturer must not keep access to class lists and marks.
    if p_role='lecturer' then delete from public.lecturer_assignments where lecturer_user_id=person.id::text; end if;
  end if;
  perform app_private.audit(case when p_enabled then 'staff.grant' else 'staff.revoke' end,'user',person.id::text,null,jsonb_build_object('role',p_role));
end $$;

-- ---------------------------------------------------------------------------
-- 5. Access
-- ---------------------------------------------------------------------------

revoke all on function app_private.drop_empty_draft(text),app_private.confirmed_account(text),app_private.require_new_student(text),
  app_private.link_student(text,text) from public, anonymous, authenticated;
do $$
declare name text;
begin
  foreach name in array array['admin_add_student(text,text,text,text,text,uuid,uuid,integer,date)','claim_student_record()',
    'admin_change_student_email(uuid,text)','admin_correct_student_matricule(uuid,text,text)','admin_move_students_up(uuid[],integer)'] loop
    execute format('revoke all on function public.%s from public, anonymous', name);
    execute format('grant execute on function public.%s to authenticated', name);
  end loop;
end $$;
