-- Turns the campus schema into a working admissions system.
--
-- Contents
--   1. Clean start: remove earlier policies and functions
--   2. New columns and tables
--   3. Helpers
--   4. What an application still needs
--   5. Applicant actions
--   6. Fee payments
--   7. Emails and referee links
--   8. Staff actions
--   9. Access: who may read and write each table
--
-- Who runs what
--   authenticated   a signed-in person, through the Data API. Sees only what section 9 allows.
--   database owner  the website's own server. It alone may call the functions in app_private
--                   that confirm payments, send emails and open referee links.
--
-- Messages raised with code 22023 are written for people and shown on the screen.

-- ---------------------------------------------------------------------------
-- 1. Clean start
-- ---------------------------------------------------------------------------

create schema if not exists app_private;

do $$
declare item record;
begin
  for item in select policyname, tablename from pg_policies where schemaname='public' loop
    execute format('drop policy %I on public.%I', item.policyname, item.tablename);
  end loop;
end $$;

drop function if exists public.start_applicant_application(uuid,uuid);
drop function if exists public.submit_applicant_application(uuid);
drop function if exists public.complete_application_step(uuid,text,jsonb);

-- ---------------------------------------------------------------------------
-- 2. New columns and tables
-- ---------------------------------------------------------------------------

alter table public.user_profiles
  add column first_name text not null default '',
  add column last_name text not null default '';
-- user_id identifies a person. Someone whose account was deleted may sign up again with the same address.
alter table public.user_profiles drop constraint user_profiles_email_key;
-- An application without a fee is not supported, so a zero can only be a mistake.
alter table public.fee_schedules add constraint fee_schedules_not_free check (amount_minor>0);

-- An application exists from the first visit, before a campus and programme are chosen.
alter table public.applications
  alter column campus_id drop not null,
  alter column programme_id drop not null,
  add column status_note text;
create unique index applications_one_per_cycle on public.applications(applicant_user_id,cycle_id) where status<>'withdrawn';
create sequence public.application_number_seq;

alter table public.application_step_progress add constraint application_step_progress_key check (step_key in (
  'pick_course','education','personal_information','marital_status','finance','christian_experience',
  'ministerial_interest','pledge','referees','credential_uploads','medical_clearance','payment','entrance_exam'));

-- "kind" matches programme_requirements.code, or is 'medical_form'.
alter table public.application_documents add column kind text not null;
create index application_documents_application on public.application_documents(application_id,kind);

create unique index invoices_one_per_application on public.invoices(application_id) where status<>'void';
create unique index payments_one_open_per_invoice on public.payments(invoice_id) where status in ('pending','processing');
create sequence public.invoice_number_seq;

create table public.referee_invites(
  id uuid primary key default gen_random_uuid(),
  referee_id uuid not null references public.referees(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.referee_responses(
  referee_id uuid primary key references public.referees(id) on delete restrict,
  recommendation text not null check (length(recommendation) between 1 and 5000),
  submitted_at timestamptz not null default now()
);

create table public.ministry_areas(
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

create table public.quotes(
  id uuid primary key default gen_random_uuid(),
  text text not null check (length(text) between 1 and 1000),
  source text not null,
  author text,
  translation text,
  category text not null check (category in ('biblical','theological','educational','moral','ministry')),
  rights_note text not null default '',
  status text not null default 'draft' check (status in ('draft','approved','archived')),
  updated_at timestamptz not null default now(),
  -- Scripture must come from a translation that is free to publish.
  constraint quotes_free_translation check (category<>'biblical' or coalesce(translation,'') in ('KJV','WEB')),
  constraint quotes_approved_with_rights check (category='biblical' or status<>'approved' or (author is not null and rights_note<>''))
);
create table public.quote_favorites(
  user_id text not null references public.user_profiles(user_id) on delete cascade,
  quote_id uuid not null references public.quotes(id) on delete cascade,
  primary key(user_id,quote_id)
);

-- pledge_text: applicants sign exactly this. exam_required_before_submission: 'true' or 'false'.
create table public.portal_settings(
  key text primary key check (key in ('pledge_text','exam_required_before_submission')),
  value text not null
);
insert into public.portal_settings(key,value) values ('pledge_text',''),('exam_required_before_submission','false');

do $$
declare name text;
begin
  foreach name in array array['referee_invites','referee_responses','ministry_areas','quotes','quote_favorites','portal_settings'] loop
    execute format('alter table public.%I enable row level security', name);
  end loop;
  -- Every table is protected, on a fresh database as well.
  for name in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', name);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------------

create or replace function app_private.has_role(required_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.user_role_assignments where user_id=auth.user_id() and role_code=required_role);
$$;

create or replace function app_private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.user_role_assignments where user_id=auth.user_id() and role_code in ('registrar','admin'));
$$;

create or replace function app_private.is_finance()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.user_role_assignments where user_id=auth.user_id() and role_code in ('finance','registrar','admin'));
$$;

create or replace function app_private.require_staff()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.is_staff() then raise exception 'Staff access required' using errcode='42501'; end if;
end $$;

create or replace function app_private.owns_application(p_application_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.applications where id=p_application_id and applicant_user_id=auth.user_id());
$$;

-- Answers can change before submission, or after staff ask for more information.
create or replace function app_private.can_edit_application(p_application_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.applications where id=p_application_id
    and applicant_user_id=auth.user_id() and status in ('draft','awaiting_information'));
$$;

create or replace function app_private.teaches(p_offering_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.lecturer_assignments where offering_id=p_offering_id and lecturer_user_id=auth.user_id());
$$;

create or replace function app_private.attends(p_offering_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.class_enrolments enrolment join public.students student on student.id=enrolment.student_id
    where enrolment.offering_id=p_offering_id and student.user_id=auth.user_id() and enrolment.status in ('enrolled','completed'));
$$;

create or replace function app_private.is_self_student(p_student_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.students where id=p_student_id and user_id=auth.user_id());
$$;

create or replace function app_private.audit(p_action text,p_entity_type text,p_entity_id text,p_reason text default null,p_metadata jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_events(actor_user_id,action,entity_type,entity_id,reason,metadata)
    values((select user_id from public.user_profiles where user_id=auth.user_id()),p_action,p_entity_type,p_entity_id,nullif(trim(p_reason),''),p_metadata);
$$;

-- Records every change that staff make to the lists behind the application.
create or replace function app_private.audit_list_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare changed jsonb := to_jsonb(coalesce(new,old));
begin
  perform app_private.audit(lower(tg_op),tg_table_name,coalesce(changed->>'id',changed->>'key'),null,changed);
  return coalesce(new,old);
end $$;

do $$
declare name text;
begin
  foreach name in array array['campuses','programmes','admission_cycles','programme_requirements','fee_schedules','ministry_areas','quotes','portal_settings','entrance_exam_sessions'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function app_private.audit_list_change()', name);
  end loop;
end $$;

create or replace function app_private.setting(p_key text)
returns text language sql stable security definer set search_path = '' as $$
  select value from public.portal_settings where key=p_key;
$$;

create or replace function app_private.cycle_is_open(p_cycle_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admission_cycles where id=p_cycle_id and status='open'
    and coalesce(starts_on,current_date)<=current_date and coalesce(application_deadline,current_date)>=current_date);
$$;

create or replace function app_private.queue_email(p_recipient text,p_template text,p_payload jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.email_outbox(recipient,template_key,payload) values(p_recipient,p_template,p_payload);
$$;

create or replace function app_private.queue_applicant_email(p_application_id uuid,p_template text,p_payload jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  select app_private.queue_email(person.email,p_template,
    p_payload||jsonb_build_object('name',person.first_name,'number',app.application_number))
  from public.applications app join public.user_profiles person on person.user_id=app.applicant_user_id
  where app.id=p_application_id;
$$;

-- True when any of the named fields is absent or blank.
create or replace function app_private.any_blank(p_data jsonb, variadic p_fields text[])
returns boolean language sql immutable set search_path = '' as $$
  select exists(select 1 from unnest(p_fields) as field(name) where nullif(trim(p_data->>field.name),'') is null);
$$;

-- ---------------------------------------------------------------------------
-- 4. What an application still needs
-- ---------------------------------------------------------------------------

create or replace function app_private.fee_is_paid(p_application_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.invoices where application_id=p_application_id and status='paid');
$$;

create or replace function app_private.has_usable_document(p_application_id uuid,p_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.application_documents where application_id=p_application_id and kind=p_kind
    and scan_status not in ('infected','rejected') and review_status not in ('rejected','needs_reupload'));
$$;

-- Labels of the required documents that are missing or were rejected.
create or replace function app_private.missing_documents(p_application_id uuid)
returns setof text language sql stable security definer set search_path = '' as $$
  select requirement.label
  from public.applications app
  join public.programme_requirements requirement
    on requirement.programme_id=app.programme_id and requirement.cycle_id=app.cycle_id
  where app.id=p_application_id and requirement.requirement_type='document' and requirement.required and requirement.active
    and (requirement.configuration->>'only_if_married' is distinct from 'true' or exists(
      select 1 from public.application_step_progress step
      where step.application_id=app.id and step.step_key='marital_status' and step.data->>'status'='Married'))
    and not app_private.has_usable_document(app.id,requirement.code)
  order by requirement.label;
$$;

create or replace function app_private.document_list_is_published(p_application_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.applications app join public.programme_requirements requirement
      on requirement.programme_id=app.programme_id and requirement.cycle_id=app.cycle_id
    where app.id=p_application_id and requirement.requirement_type='document' and requirement.active);
$$;

create or replace function app_private.required_referees(p_application_id uuid)
returns setof text language sql stable security definer set search_path = '' as $$
  select requirement.label
  from public.applications app
  join public.programme_requirements requirement
    on requirement.programme_id=app.programme_id and requirement.cycle_id=app.cycle_id
  where app.id=p_application_id and requirement.requirement_type='referee' and requirement.required and requirement.active
  order by requirement.label;
$$;

-- The single answer to "what still stops this application from being submitted?".
-- The overview page shows this list and submit_application() enforces it, so they cannot disagree.
create or replace function public.application_blockers(p_application_id uuid)
returns table(step_key text, message text)
language plpgsql stable security definer set search_path = '' as $$
declare app public.applications;
begin
  select * into app from public.applications where id=p_application_id;
  if app.id is null or not (app.applicant_user_id=auth.user_id() or app_private.is_staff()) then
    raise exception 'Application not available' using errcode='42501';
  end if;

  if app.status='draft' and not app_private.cycle_is_open(app.cycle_id) then
    return query select null::text, 'Applications for this intake are closed.'::text;
  end if;
  if not exists(select 1 from neon_auth."user" u where u.id::text=app.applicant_user_id and u."emailVerified") then
    return query select null::text, 'Confirm your email address.'::text;
  end if;

  return query
    select required.key, 'Complete this section.'::text
    from unnest(array['pick_course','education','personal_information','marital_status','finance','christian_experience',
      'ministerial_interest','pledge','referees','credential_uploads','medical_clearance']) as required(key)
    where not exists(select 1 from public.application_step_progress step
      where step.application_id=app.id and step.step_key=required.key and step.status='complete');

  if not app_private.fee_is_paid(app.id) then
    return query select 'payment'::text, 'Pay the application fee.'::text;
  end if;
  if app_private.setting('exam_required_before_submission')='true' and not exists(
    select 1 from public.entrance_exam_results where application_id=app.id and outcome in ('pass','fail','exempt')
  ) then
    return query select 'entrance_exam'::text, 'Sit the entrance exam.'::text;
  end if;
  if app.programme_id is not null and not app_private.document_list_is_published(app.id) then
    return query select 'credential_uploads'::text, 'The document list for this programme is not published yet.'::text;
  end if;
  return query select 'credential_uploads'::text, 'Upload: '||missing||'.' from app_private.missing_documents(app.id) as missing;
  if not app_private.has_usable_document(app.id,'medical_form') then
    return query select 'medical_clearance'::text, 'Upload the completed medical form.'::text;
  end if;
  return query
    select 'referees'::text, 'Waiting for a recommendation from: '||needed||'.'
    from app_private.required_referees(app.id) as needed
    where not exists(select 1 from public.referees where application_id=app.id and relationship=needed and invitation_status='responded');
end $$;

-- ---------------------------------------------------------------------------
-- 5. Applicant actions
-- ---------------------------------------------------------------------------

-- Creates the person's profile and application on their first visit, then keeps returning the same one.
-- p_new starts another application when a different intake is open. Returns null when there is nothing to open.
create or replace function public.start_application(p_new boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  person neon_auth."user";
  open_cycle uuid;
  found_id uuid;
begin
  select * into person from neon_auth."user" where id::text=auth.user_id();
  if person.id is null then raise exception 'Sign in first' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('start_application:'||person.id::text));

  insert into public.user_profiles(user_id,email,display_name,first_name,last_name)
    values(person.id::text,person.email,person.name,
      split_part(trim(person.name),' ',1), trim(substr(trim(person.name),length(split_part(trim(person.name),' ',1))+1)))
    on conflict(user_id) do update set email=excluded.email;
  if exists(select 1 from public.user_role_assignments where user_id=person.id::text and role_code in ('registrar','finance','admin','lecturer')) then
    return null;
  end if;
  insert into public.user_role_assignments(user_id,role_code) values(person.id::text,'applicant') on conflict do nothing;

  select id into open_cycle from public.admission_cycles where app_private.cycle_is_open(id) order by starts_on desc nulls last, code desc limit 1;
  select id into found_id from public.applications where applicant_user_id=person.id::text and cycle_id=open_cycle and status<>'withdrawn';
  if found_id is null and not p_new then
    select id into found_id from public.applications where applicant_user_id=person.id::text order by created_at desc limit 1;
  end if;
  if found_id is null and open_cycle is not null then
    insert into public.applications(applicant_user_id,cycle_id,application_number)
      values(person.id::text,open_cycle,'APP-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.application_number_seq')::text,5,'0'))
      returning id into found_id;
  end if;
  return found_id;
end $$;

create or replace function app_private.save_course_choice(p_app public.applications,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if app_private.any_blank(p_data,'campus_id','programme_id') then
    raise exception 'Choose a campus and a programme' using errcode='22023';
  end if;
  if not exists(select 1 from public.campuses where id=(p_data->>'campus_id')::uuid and active)
    or not exists(select 1 from public.programmes where id=(p_data->>'programme_id')::uuid and active) then
    raise exception 'Choose an active campus and programme' using errcode='22023';
  end if;
  if p_app.programme_id is distinct from (p_data->>'programme_id')::uuid then
    if app_private.fee_is_paid(p_app.id) then
      raise exception 'The fee is already paid for another programme. Ask the Registrar to change it.' using errcode='22023';
    end if;
    -- The fee belongs to the programme, so an unpaid invoice for the old one is cancelled.
    -- If money still arrives for it, settle_payment() reports a mismatch and staff see a warning.
    update public.payments set status='failed',updated_at=now() where status='pending'
      and invoice_id in (select id from public.invoices where application_id=p_app.id);
    update public.invoices set status='void' where application_id=p_app.id and status='open';
  end if;
  update public.applications set campus_id=(p_data->>'campus_id')::uuid,programme_id=(p_data->>'programme_id')::uuid,updated_at=now()
    where id=p_app.id;
end $$;

create or replace function app_private.save_education(p_app public.applications,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare entries jsonb := coalesce(p_data->'entries','[]');
begin
  if jsonb_typeof(entries)<>'array' or jsonb_array_length(entries)=0
    or exists(select 1 from jsonb_array_elements(entries) item where app_private.any_blank(item,'institution','qualification','year','grade'))
  then raise exception 'Education details are incomplete' using errcode='22023'; end if;
  delete from public.education_records where application_id=p_app.id;
  insert into public.education_records(application_id,institution,qualification,year_completed,grade)
    select p_app.id,trim(item->>'institution'),trim(item->>'qualification'),(item->>'year')::integer,trim(item->>'grade')
    from jsonb_array_elements(entries) item;
end $$;

-- Queues an email for each referee who has not answered and has no working link.
-- The daily limit stops one account from using our address to write to many strangers.
create or replace function app_private.request_recommendations(p_application_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare queued integer;
begin
  insert into public.email_outbox(recipient,template_key,payload)
    select referee.email,'referee_request',jsonb_build_object('referee_id',referee.id,'application_id',p_application_id)
    from public.referees referee
    where referee.application_id=p_application_id and referee.invitation_status<>'responded'
      and (not exists(select 1 from public.referee_invites invite where invite.referee_id=referee.id and invite.used_at is null and invite.expires_at>now())
        or 'failed'=(select mail.status from public.email_outbox mail where mail.template_key='referee_request'
          and mail.payload->>'referee_id'=referee.id::text order by mail.created_at desc limit 1))
      and not exists(select 1 from public.email_outbox mail where mail.template_key='referee_request'
        and mail.payload->>'referee_id'=referee.id::text and mail.status in ('queued','sending'));
  get diagnostics queued = row_count;
  if queued>0 and (select count(*) from public.email_outbox where template_key='referee_request'
    and payload->>'application_id'=p_application_id::text and created_at>now()-interval '1 day')>12 then
    raise exception 'Too many referee emails today. Try again tomorrow.' using errcode='22023';
  end if;
  return queued;
end $$;

create or replace function public.resend_referee_requests(p_application_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.can_edit_application(p_application_id) then raise exception 'Application not available' using errcode='42501'; end if;
  return app_private.request_recommendations(p_application_id);
end $$;

create or replace function app_private.save_referees(p_app public.applications,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  entries jsonb := coalesce(p_data->'referees','[]');
  own_email text;
  missing_kind text;
begin
  if jsonb_typeof(entries)='array' and jsonb_array_length(entries)>6 then raise exception 'Name up to six referees' using errcode='22023'; end if;
  if jsonb_typeof(entries)<>'array' or jsonb_array_length(entries)=0
    or exists(select 1 from jsonb_array_elements(entries) item where app_private.any_blank(item,'kind','name','email','phone'))
  then raise exception 'Referee details are incomplete' using errcode='22023'; end if;
  select lower(email) into own_email from public.user_profiles where user_id=p_app.applicant_user_id;
  if exists(select 1 from jsonb_array_elements(entries) item where lower(trim(item->>'email'))=own_email) then
    raise exception 'You cannot be your own referee' using errcode='22023';
  end if;
  if (select count(*)<>count(distinct lower(trim(item->>'email'))) from jsonb_array_elements(entries) item) then
    raise exception 'Each referee needs a different email address' using errcode='22023';
  end if;
  select needed into missing_kind from app_private.required_referees(p_app.id) as needed
    where not exists(select 1 from jsonb_array_elements(entries) item where item->>'kind'=needed) limit 1;
  if missing_kind is not null then raise exception 'Add this referee: %',missing_kind using errcode='22023'; end if;

  -- A recommendation that has arrived is never deleted, even if the applicant edits the list.
  delete from public.referees referee where referee.application_id=p_app.id and referee.invitation_status<>'responded'
    and not exists(select 1 from jsonb_array_elements(entries) item
      where lower(trim(item->>'email'))=referee.email and item->>'kind'=referee.relationship);
  update public.referees referee set full_name=trim(item->>'name'),phone=trim(item->>'phone')
    from jsonb_array_elements(entries) item
    where referee.application_id=p_app.id and referee.invitation_status<>'responded'
      and lower(trim(item->>'email'))=referee.email and item->>'kind'=referee.relationship;
  insert into public.referees(application_id,relationship,full_name,email,phone)
    select p_app.id,item->>'kind',trim(item->>'name'),lower(trim(item->>'email')),trim(item->>'phone')
    from jsonb_array_elements(entries) item
    where not exists(select 1 from public.referees referee where referee.application_id=p_app.id
      and referee.email=lower(trim(item->>'email')) and referee.relationship=item->>'kind');
  perform app_private.request_recommendations(p_app.id);
end $$;

-- Checks one section on the server, stores it and marks it complete.
create or replace function public.complete_application_step(p_application_id uuid,p_step_key text,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare app public.applications;
begin
  -- Lock first, then check: a submission in another tab may have just finished.
  select * into app from public.applications where id=p_application_id for update;
  if not app_private.can_edit_application(p_application_id) then raise exception 'Application not available' using errcode='42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Section data must be an object' using errcode='22023'; end if;

  case p_step_key
    when 'pick_course' then perform app_private.save_course_choice(app,p_data);
    when 'education' then perform app_private.save_education(app,p_data);
    when 'referees' then
      if app.programme_id is null then raise exception 'Choose a programme first' using errcode='22023'; end if;
      perform app_private.save_referees(app,p_data);
    when 'personal_information' then
      if app_private.any_blank(p_data,'first_name','last_name','date_of_birth','gender','nationality','id_card_number','address','phone','emergency_contact')
      then raise exception 'Personal details are incomplete' using errcode='22023'; end if;
      if (p_data->>'date_of_birth')::date>=current_date then raise exception 'Date of birth must be in the past' using errcode='22023'; end if;
      update public.user_profiles set first_name=trim(p_data->>'first_name'),last_name=trim(p_data->>'last_name'),
        display_name=trim(p_data->>'first_name')||' '||trim(p_data->>'last_name'),phone=trim(p_data->>'phone'),updated_at=now()
        where user_id=app.applicant_user_id;
    when 'credential_uploads' then
      if app.programme_id is null then raise exception 'Choose a programme first' using errcode='22023'; end if;
      -- An empty list means that staff have not set it up yet, not that nothing is needed.
      if not app_private.document_list_is_published(app.id) then
        raise exception 'The document list for this programme is not published yet' using errcode='22023';
      end if;
      if exists(select 1 from app_private.missing_documents(app.id)) then raise exception 'Required documents are missing' using errcode='22023'; end if;
    when 'medical_clearance' then
      if not app_private.has_usable_document(app.id,'medical_form') then raise exception 'Upload the completed medical form' using errcode='22023'; end if;
    when 'ministerial_interest' then
      if jsonb_typeof(p_data->'areas') is distinct from 'array' or jsonb_array_length(p_data->'areas')=0 then
        raise exception 'Choose at least one ministry area' using errcode='22023';
      end if;
    when 'marital_status' then
      if app_private.any_blank(p_data,'status') then raise exception 'Marital status is required' using errcode='22023'; end if;
      if p_data->>'status'='Married' and app_private.any_blank(p_data,'spouse_name') then
        raise exception 'Spouse name is required when married' using errcode='22023';
      end if;
    when 'christian_experience' then
      if app_private.any_blank(p_data,'testimony','call_to_ministry','church','pastor','years','baptism') then
        raise exception 'Christian experience is incomplete' using errcode='22023';
      end if;
    when 'finance' then
      if app_private.any_blank(p_data,'source') then raise exception 'Funding source is required' using errcode='22023'; end if;
    when 'pledge' then
      if coalesce(app_private.setting('pledge_text'),'')='' then raise exception 'The pledge wording is not published yet' using errcode='22023'; end if;
      if p_data->>'agreed' is distinct from 'true' or app_private.any_blank(p_data,'signature') then
        raise exception 'Agree to the pledge and sign it' using errcode='22023';
      end if;
      -- Keep the exact words that were signed, in case the wording changes later.
      p_data := p_data||jsonb_build_object('signed_at',now(),'signed_text',app_private.setting('pledge_text'));
    when 'payment' then raise exception 'Payment is confirmed by the payment provider or the bursary' using errcode='42501';
    when 'entrance_exam' then raise exception 'The entrance exam is recorded by staff' using errcode='42501';
    else raise exception 'Unknown application section' using errcode='22023';
  end case;

  insert into public.application_step_progress(application_id,step_key,status,data) values(app.id,p_step_key,'complete',p_data)
    on conflict(application_id,step_key) do update set status='complete',data=excluded.data,updated_at=now();
end $$;

create or replace function public.submit_application(p_application_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare blocker record;
begin
  perform 1 from public.applications where id=p_application_id for update;
  if not app_private.can_edit_application(p_application_id) then raise exception 'Application not available' using errcode='42501'; end if;
  select * into blocker from public.application_blockers(p_application_id) limit 1;
  if found then raise exception '%',blocker.message using errcode='22023'; end if;
  update public.applications set status='submitted',submitted_at=now(),status_note=null,updated_at=now() where id=p_application_id;
  perform app_private.queue_applicant_email(p_application_id,'application_submitted');
  perform app_private.audit('application.submit','application',p_application_id::text);
end $$;

-- ---------------------------------------------------------------------------
-- 6. Fee payments
-- ---------------------------------------------------------------------------

create or replace function app_private.fee_for(p_application_id uuid)
returns public.fee_schedules language sql stable security definer set search_path = '' as $$
  select fee.* from public.applications app join public.fee_schedules fee
    on fee.programme_id=app.programme_id and fee.cycle_id=app.cycle_id and fee.fee_code='application' and fee.active
  where app.id=p_application_id;
$$;

-- Finds the application's fee invoice, or creates it. Until it is paid, it follows the fee that staff have set.
create or replace function app_private.fee_invoice(p_application_id uuid)
returns public.invoices language plpgsql security definer set search_path = '' as $$
declare
  invoice public.invoices;
  fee public.fee_schedules := app_private.fee_for(p_application_id);
begin
  perform 1 from public.applications where id=p_application_id for update;
  select * into invoice from public.invoices where application_id=p_application_id and status<>'void';
  if invoice.status='paid' then return invoice; end if;
  if fee.id is null then raise exception 'The application fee is not set yet' using errcode='22023'; end if;
  if invoice.id is not null then
    update public.invoices set amount_due_minor=fee.amount_minor,fee_schedule_id=fee.id where id=invoice.id returning * into invoice;
    return invoice;
  end if;
  insert into public.invoices(application_id,fee_schedule_id,invoice_number,amount_due_minor,currency)
    values(p_application_id,fee.id,'INV-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.invoice_number_seq')::text,6,'0'),fee.amount_minor,fee.currency)
    returning * into invoice;
  return invoice;
end $$;

-- Records the attempt before the provider is contacted, so money can never arrive without a record.
create or replace function app_private.begin_payment(p_application_id uuid,p_provider text)
returns public.payments language plpgsql security definer set search_path = '' as $$
declare
  invoice public.invoices := app_private.fee_invoice(p_application_id);
  payment public.payments;
begin
  if invoice.status='paid' then raise exception 'The fee is already paid' using errcode='22023'; end if;
  insert into public.payments(invoice_id,provider,amount_minor,currency) values(invoice.id,p_provider,invoice.amount_due_minor,invoice.currency)
    returning * into payment;
  return payment;
end $$;

-- Stores the provider's final answer. Safe to repeat. Returns 'paid', 'failed' or 'mismatch'.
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

-- For fees paid in cash or by deposit. The bursary receipt number makes each entry traceable and unique.
create or replace function public.admin_record_bursary_payment(p_application_id uuid,p_receipt_number text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments;
  receipt text := 'bursary:'||upper(trim(p_receipt_number));
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  if nullif(trim(p_receipt_number),'') is null then raise exception 'Enter the bursary receipt number' using errcode='22023'; end if;
  if exists(select 1 from public.payments where provider_reference=receipt) then
    raise exception 'This receipt number is already recorded' using errcode='22023';
  end if;
  -- The applicant came to the bursary instead of finishing online. If that payment still arrives, it is marked as a duplicate.
  update public.payments set status='failed',updated_at=now() where status='pending'
    and invoice_id in (select id from public.invoices where application_id=p_application_id);
  payment := app_private.begin_payment(p_application_id,'bursary');
  update public.payments set provider_reference=receipt where id=payment.id;
  perform app_private.settle_payment(payment.id,true,payment.amount_minor,payment.currency::text,receipt);
end $$;

-- ---------------------------------------------------------------------------
-- 7. Emails and referee links (website server only)
-- ---------------------------------------------------------------------------

-- Takes emails that are due. Two workers never take the same one; a crashed attempt is retried after 10 minutes.
create or replace function app_private.claim_emails(p_limit integer)
returns setof public.email_outbox language sql security definer set search_path = '' as $$
  update public.email_outbox set status='sending',attempts=attempts+1,next_attempt_at=now()
  where id in (
    select id from public.email_outbox
    where (status='queued' and next_attempt_at<=now()) or (status='sending' and next_attempt_at<now()-interval '10 minutes')
    order by created_at limit p_limit for update skip locked)
  returning *;
$$;

-- Waits longer after each failure and gives up after five attempts, which staff can see.
create or replace function app_private.finish_email(p_id uuid,p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.email_outbox set last_error=p_error,
    status=case when p_error is null then 'sent' when attempts>=5 then 'failed' else 'queued' end,
    next_attempt_at=now()+(interval '5 minutes'*power(3,attempts))
  where id=p_id;
$$;

create or replace function app_private.create_referee_invite(p_referee_id uuid,p_token_hash text)
returns table(referee_name text,applicant_name text) language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.referees where id=p_referee_id and invitation_status<>'responded') then return; end if;
  delete from public.referee_invites where referee_id=p_referee_id and used_at is null;
  insert into public.referee_invites(referee_id,token_hash,expires_at) values(p_referee_id,p_token_hash,now()+interval '14 days');
  update public.referees set invitation_status='sent',invited_at=now() where id=p_referee_id;
  return query select referee.full_name,person.display_name from public.referees referee
    join public.applications app on app.id=referee.application_id
    join public.user_profiles person on person.user_id=app.applicant_user_id where referee.id=p_referee_id;
end $$;

create or replace function app_private.view_referee_invite(p_token_hash text)
returns table(referee_name text,relationship text,applicant_name text,expires_at timestamptz)
language sql security definer set search_path = '' as $$
  select referee.full_name,referee.relationship,person.display_name,invite.expires_at
  from public.referee_invites invite
  join public.referees referee on referee.id=invite.referee_id
  join public.applications app on app.id=referee.application_id
  join public.user_profiles person on person.user_id=app.applicant_user_id
  where invite.token_hash=p_token_hash and invite.used_at is null and invite.expires_at>now();
$$;

-- Returns false when the link is unknown, expired or already used.
create or replace function app_private.submit_recommendation(p_token_hash text,p_recommendation text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  update public.referee_invites set used_at=now() where token_hash=p_token_hash and used_at is null and expires_at>now()
    returning referee_id into target;
  if target is null then return false; end if;
  insert into public.referee_responses(referee_id,recommendation) values(target,trim(p_recommendation));
  update public.referees set invitation_status='responded',responded_at=now() where id=target;
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Staff actions
-- ---------------------------------------------------------------------------

create or replace function public.admin_review_document(p_document_id uuid,p_review_status text,p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  if p_review_status not in ('accepted','rejected') then raise exception 'Unknown review result' using errcode='22023'; end if;
  if p_review_status='rejected' and nullif(trim(p_note),'') is null then raise exception 'Say why the document was rejected' using errcode='22023'; end if;
  update public.application_documents set review_status=p_review_status,review_note=nullif(trim(p_note),''),
    reviewed_by=auth.user_id(),reviewed_at=now() where id=p_document_id;
  if not found then raise exception 'Document not found' using errcode='22023'; end if;
  perform app_private.audit('document.'||p_review_status,'application_document',p_document_id::text,p_note);
end $$;

-- The allowed moves. src/features/staff/status-changes.ts mirrors this for the buttons; a test keeps the two equal.
create or replace function app_private.allowed_status_changes(p_from text)
returns text[] language sql immutable set search_path = '' as $$
  select case p_from
    when 'submitted'    then array['under_review','awaiting_information']
    when 'under_review' then array['admitted','waitlisted','rejected','awaiting_information']
    when 'waitlisted'   then array['admitted','rejected','under_review']
    when 'admitted'     then array['under_review']
    when 'rejected'     then array['under_review']
    else array[]::text[]
  end;
$$;

create or replace function public.admin_set_application_status(p_application_id uuid,p_status text,p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  note text := nullif(trim(p_note),'');
begin
  perform app_private.require_staff();
  select status into current_status from public.applications where id=p_application_id for update;
  if current_status is null then raise exception 'Application not found' using errcode='22023'; end if;
  if not (p_status=any(app_private.allowed_status_changes(current_status))) then
    raise exception 'This status change is not allowed' using errcode='22023';
  end if;
  if note is null and (p_status in ('awaiting_information','rejected') or current_status in ('admitted','rejected')) then
    raise exception 'A note is required for this change' using errcode='22023';
  end if;
  update public.applications set status=p_status,status_note=note,updated_at=now() where id=p_application_id;
  if p_status in ('admitted','waitlisted','rejected') then
    insert into public.admission_decisions(application_id,decision,decided_by,decision_reason) values(p_application_id,p_status,auth.user_id(),note)
      on conflict(application_id) do update set decision=excluded.decision,decided_by=excluded.decided_by,
        decision_reason=excluded.decision_reason,decided_at=now(),validation_status='pending',validated_by=null,validated_at=null;
  elsif current_status in ('admitted','waitlisted','rejected') then
    delete from public.admission_decisions where application_id=p_application_id;
  end if;
  perform app_private.audit('application.status','application',p_application_id::text,note,jsonb_build_object('from',current_status,'to',p_status));
  perform app_private.queue_applicant_email(p_application_id,'status_changed',jsonb_build_object('status',p_status,'note',note));
end $$;

-- Gives an applicant a place in an exam session, or records how the exam went.
create or replace function public.admin_save_exam_result(p_application_id uuid,p_session_id uuid,p_outcome text,p_score numeric default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  exam public.entrance_exam_sessions;
  is_new_session boolean;
begin
  perform app_private.require_staff();
  if p_outcome<>'exempt' and p_session_id is null then raise exception 'Choose an exam session' using errcode='22023'; end if;
  if p_score is not null and p_score not between 0 and 100 then raise exception 'The score must be between 0 and 100' using errcode='22023'; end if;
  if (p_outcome in ('pass','fail'))<>(p_score is not null) then raise exception 'Enter a score for a pass or a fail, and only then' using errcode='22023'; end if;
  select * into exam from public.entrance_exam_sessions where id=p_session_id;
  is_new_session := p_outcome='pending' and not exists(
    select 1 from public.entrance_exam_results where application_id=p_application_id and exam_session_id=p_session_id);
  delete from public.entrance_exam_results where application_id=p_application_id;
  insert into public.entrance_exam_results(application_id,exam_session_id,outcome,score,entered_by)
    values(p_application_id,p_session_id,p_outcome,p_score,auth.user_id());
  insert into public.application_step_progress(application_id,step_key,status)
    values(p_application_id,'entrance_exam',case when p_outcome in ('pass','fail','exempt') then 'complete' else 'in_progress' end)
    on conflict(application_id,step_key) do update set status=excluded.status,updated_at=now();
  perform app_private.audit('exam.result','application',p_application_id::text,null,jsonb_build_object('outcome',p_outcome,'score',p_score,'session',exam.name));
  if is_new_session then
    perform app_private.queue_applicant_email(p_application_id,'exam_scheduled',
      jsonb_build_object('exam',exam.name,'starts_at',exam.starts_at,'location',exam.location));
  end if;
end $$;

-- Tells everyone who has a place when an exam moves or is cancelled.
create or replace function app_private.announce_exam_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.queue_applicant_email(result.application_id,case when new.status='cancelled' then 'exam_cancelled' else 'exam_changed' end,
    jsonb_build_object('exam',new.name,'starts_at',new.starts_at,'location',new.location))
  from public.entrance_exam_results result where result.exam_session_id=new.id and result.outcome='pending';
  return new;
end $$;
create trigger announce_exam_change after update on public.entrance_exam_sessions for each row
  when ((old.starts_at,old.location,old.status) is distinct from (new.starts_at,new.location,new.status) and new.status<>'completed')
  execute function app_private.announce_exam_change();

create or replace function public.admin_suggest_matricule(p_application_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare prefix text;
begin
  perform app_private.require_staff();
  select 'CBTS/'||to_char(now(),'YY')||'/'||left(regexp_replace(upper(campus.code),'[^A-Z0-9]','','g'),6)||'/' into prefix
    from public.applications app join public.campuses campus on campus.id=app.campus_id where app.id=p_application_id;
  -- Corrected numbers count as used, because old papers still carry them.
  return prefix||lpad((coalesce((select max(substring(used.number from '[0-9]+$')::integer)
    from (select matricule as number from public.students
      union all select metadata->>'from' from public.audit_events where action='student.matricule') used
    where starts_with(used.number,prefix) and used.number ~ '/[0-9]{1,8}$'),0)+1)::text,4,'0');
end $$;

-- Turns an admitted applicant into a student. The application and its history stay as they are.
create or replace function public.admin_enrol_student(p_application_id uuid,p_matricule text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  app public.applications;
  student uuid;
begin
  perform app_private.require_staff();
  select * into app from public.applications where id=p_application_id for update;
  if app.status is distinct from 'admitted' then raise exception 'Only an admitted applicant can be enrolled' using errcode='22023'; end if;
  if upper(trim(p_matricule)) !~ '^[A-Z0-9][A-Z0-9/.-]{4,39}$' then raise exception 'Enter a valid matricule' using errcode='22023'; end if;
  if exists(select 1 from public.students where matricule=upper(trim(p_matricule)))
    or exists(select 1 from public.audit_events where action='student.matricule' and metadata->>'from'=upper(trim(p_matricule))) then
    raise exception 'This matricule belongs to another student' using errcode='22023';
  end if;
  if exists(select 1 from public.students where user_id=app.applicant_user_id) then
    raise exception 'This person is already a student' using errcode='22023';
  end if;
  insert into public.students(user_id,source_application_id,matricule,programme_id,campus_id,admitted_on,enrolled_on)
    values(app.applicant_user_id,app.id,upper(trim(p_matricule)),app.programme_id,app.campus_id,
      coalesce((select decided_at::date from public.admission_decisions where application_id=app.id),current_date),current_date)
    returning id into student;
  insert into public.student_status_history(student_id,new_status,changed_by,reason) values(student,'active',auth.user_id(),'Enrolled from application '||app.application_number);
  insert into public.user_role_assignments(user_id,role_code,assigned_by) values(app.applicant_user_id,'student',auth.user_id()) on conflict do nothing;
  update public.applications set status='enrolled',updated_at=now() where id=app.id;
  perform app_private.audit('student.enrol','student',student::text,null,jsonb_build_object('matricule',upper(trim(p_matricule)),'application',app.application_number));
  perform app_private.queue_applicant_email(app.id,'student_enrolled',jsonb_build_object('matricule',upper(trim(p_matricule))));
end $$;

create or replace function public.admin_correct_matricule(p_application_id uuid,p_matricule text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare student public.students;
begin
  perform app_private.require_staff();
  if nullif(trim(p_reason),'') is null then raise exception 'A reason is required' using errcode='22023'; end if;
  if upper(trim(p_matricule)) !~ '^[A-Z0-9][A-Z0-9/.-]{4,39}$' then raise exception 'Enter a valid matricule' using errcode='22023'; end if;
  select * into student from public.students where source_application_id=p_application_id for update;
  if student.id is null then raise exception 'Student not found' using errcode='22023'; end if;
  -- A number that once belonged to somebody else must keep pointing to that person.
  if exists(select 1 from public.students where matricule=upper(trim(p_matricule)) and id<>student.id)
    or exists(select 1 from public.audit_events where action='student.matricule' and metadata->>'from'=upper(trim(p_matricule)) and entity_id<>student.id::text)
  then raise exception 'This matricule belongs to another student' using errcode='22023'; end if;
  update public.students set matricule=upper(trim(p_matricule)) where id=student.id;
  perform app_private.audit('student.matricule','student',student.id::text,p_reason,jsonb_build_object('from',student.matricule,'to',upper(trim(p_matricule))));
end $$;

-- The staff queue: filter by status, search by name, email, application number or matricule (old ones too).
create or replace function public.admin_list_applications(p_search text default '',p_status text default null,p_limit integer default 25,p_offset integer default 0)
returns table(id uuid,applicant_name text,application_number text,status text,programme text,campus text,cycle text,
  fee_paid boolean,submitted_at timestamptz,created_at timestamptz,total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare term text := lower(trim(coalesce(p_search,'')));
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  return query
    select app.id,person.display_name,app.application_number,app.status,programme.name,campus.name,cycle.label,
      app_private.fee_is_paid(app.id),app.submitted_at,app.created_at,count(*) over()
    from public.applications app
    join public.user_profiles person on person.user_id=app.applicant_user_id
    join public.admission_cycles cycle on cycle.id=app.cycle_id
    left join public.programmes programme on programme.id=app.programme_id
    left join public.campuses campus on campus.id=app.campus_id
    left join public.students student on student.source_application_id=app.id
    where (p_status is null or app.status=p_status)
      and (term='' or position(term in lower(concat_ws(' ',person.display_name,person.email,app.application_number,student.matricule)))>0
        or exists(select 1 from public.audit_events event where event.action='student.matricule' and event.entity_id=student.id::text
          and position(term in lower(event.metadata->>'from'))>0))
    order by app.submitted_at asc nulls last,app.created_at desc
    limit least(greatest(p_limit,1),100) offset greatest(p_offset,0);
end $$;

create or replace function public.admin_application_counts()
returns table(status text,total bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.is_finance() then raise exception 'Staff access required' using errcode='42501'; end if;
  return query select app.status,count(*) from public.applications app group by app.status;
end $$;

-- Gives a new intake the fees and requirements of the latest intake that has any.
create or replace function public.admin_copy_intake_setup(p_cycle_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare source uuid;
begin
  perform app_private.require_staff();
  select cycle.id into source from public.admission_cycles cycle where cycle.id<>p_cycle_id
    and exists(select 1 from public.fee_schedules where cycle_id=cycle.id) order by cycle.code desc limit 1;
  insert into public.fee_schedules(programme_id,cycle_id,fee_code,label,amount_minor,currency,active)
    select programme_id,p_cycle_id,fee_code,label,amount_minor,currency,active from public.fee_schedules where cycle_id=source
    on conflict do nothing;
  insert into public.programme_requirements(programme_id,cycle_id,requirement_type,code,label,description,required,configuration,active)
    select programme_id,p_cycle_id,requirement_type,code,label,description,required,configuration,active from public.programme_requirements where cycle_id=source
    on conflict do nothing;
end $$;

-- Puts emails that were given up back in the queue, for example after the email service is repaired.
create or replace function public.admin_retry_emails()
returns integer language plpgsql security definer set search_path = '' as $$
declare retried integer;
begin
  perform app_private.require_staff();
  update public.email_outbox set status='queued',attempts=0,next_attempt_at=now() where status='failed';
  get diagnostics retried = row_count;
  return retried;
end $$;

create or replace function public.admin_list_staff()
returns table(email text,display_name text,role_code text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.has_role('admin') then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query select person.email,person.display_name,assigned.role_code
    from public.user_role_assignments assigned join public.user_profiles person on person.user_id=assigned.user_id
    where assigned.role_code in ('registrar','finance','admin') order by person.display_name,assigned.role_code;
end $$;

create or replace function public.admin_set_staff_role(p_email text,p_role text,p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare person neon_auth."user";
begin
  if not app_private.has_role('admin') then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_role not in ('registrar','finance','admin') then raise exception 'Unknown staff role' using errcode='22023'; end if;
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
  end if;
  perform app_private.audit(case when p_enabled then 'staff.grant' else 'staff.revoke' end,'user',person.id::text,null,jsonb_build_object('role',p_role));
end $$;

-- ---------------------------------------------------------------------------
-- 9. Access
-- ---------------------------------------------------------------------------
-- Grants decide WHICH operations are possible; policies decide WHICH rows. Both must allow it.

revoke all on all tables in schema public from public, anonymous, authenticated;
revoke all on all sequences in schema public from public, anonymous, authenticated;
revoke all on all functions in schema app_private from public, anonymous, authenticated;
do $$
declare item record;
begin
  -- Our own functions only; those that belong to an extension keep their defaults.
  for item in select proc.oid::regprocedure as signature from pg_proc proc where proc.pronamespace='public'::regnamespace
    and not exists(select 1 from pg_depend where objid=proc.oid and deptype='e') loop
    execute format('revoke all on function %s from public, anonymous', item.signature);
    execute format('grant execute on function %s to authenticated', item.signature);
  end loop;
end $$;

grant usage on schema public, app_private to authenticated;
grant execute on function app_private.has_role(text),app_private.is_staff(),app_private.is_finance(),app_private.owns_application(uuid),
  app_private.can_edit_application(uuid),app_private.teaches(uuid),app_private.attends(uuid),app_private.is_self_student(uuid) to authenticated;

grant select on all tables in schema public to authenticated;
revoke select on public.referee_invites from authenticated;

-- Applicants write only draft answers and saved verses. Everything else goes through a function.
grant insert,update on public.application_step_progress to authenticated;
grant insert,delete on public.quote_favorites to authenticated;

-- Lists that staff edit directly. Every change is audited by a trigger.
grant insert,update on public.campuses,public.programmes,public.admission_cycles,public.programme_requirements,
  public.fee_schedules,public.ministry_areas,public.quotes,public.entrance_exam_sessions to authenticated;
grant update on public.portal_settings to authenticated;

-- Academic records.
grant insert,update,delete on public.academic_years,public.announcements,public.assessment_components,public.attendance_records,
  public.attendance_sessions,public.class_enrolments,public.course_offerings,public.courses,public.departments,public.grades,
  public.lecturer_assignments,public.result_publications,public.timetable_events to authenticated;

-- People and applications
create policy read_own_or_staff on public.user_profiles for select to authenticated using (user_id=auth.user_id() or app_private.is_finance());
create policy read_own_or_admin on public.user_role_assignments for select to authenticated using (user_id=auth.user_id() or app_private.has_role('admin'));
create policy read_all on public.roles for select to authenticated using (true);
create policy read_own_or_staff on public.applications for select to authenticated using (applicant_user_id=auth.user_id() or app_private.is_finance());

create policy read_own_or_staff on public.application_step_progress for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy save_draft on public.application_step_progress for insert to authenticated
  with check (app_private.can_edit_application(application_id) and status='in_progress' and step_key not in ('payment','entrance_exam'));
create policy change_draft on public.application_step_progress for update to authenticated
  using (app_private.can_edit_application(application_id) and status<>'complete' and step_key not in ('payment','entrance_exam'))
  with check (app_private.can_edit_application(application_id) and status='in_progress');

create policy read_own_or_staff on public.education_records for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy read_own_or_staff on public.referees for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy read_staff on public.referee_responses for select to authenticated using (app_private.is_staff());
create policy read_own_or_staff on public.application_documents for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy read_own_or_staff on public.entrance_exam_results for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy read_own_or_staff on public.admission_decisions for select to authenticated using (app_private.owns_application(application_id) or app_private.is_staff());
create policy read_staff on public.application_reviews for select to authenticated using (app_private.is_staff());
create policy read_staff on public.admission_letters for select to authenticated using (app_private.is_staff());

-- Money
create policy read_own_or_finance on public.invoices for select to authenticated
  using (app_private.is_finance() or student_user_id=auth.user_id() or app_private.owns_application(application_id));
create policy read_own_or_finance on public.payments for select to authenticated using (exists(select 1 from public.invoices where id=invoice_id));
create policy read_finance on public.payment_events for select to authenticated using (app_private.is_finance());

-- Records of what happened
create policy read_staff on public.audit_events for select to authenticated using (app_private.is_staff());
create policy read_staff on public.email_outbox for select to authenticated using (app_private.is_staff());

-- Lists behind the application: everyone reads what is in use, staff read and change everything
do $$
declare item record;
begin
  for item in select * from (values
    ('campuses','active'),('programmes','active'),('admission_cycles','status=''open'''),('programme_requirements','active'),
    ('fee_schedules','active'),('ministry_areas','active'),('entrance_exam_sessions','true')) as list(name,visible) loop
    execute format('create policy read_current_or_staff on public.%I for select to authenticated using ((%s) or app_private.is_finance())',item.name,item.visible);
    execute format('create policy add_staff on public.%I for insert to authenticated with check (app_private.is_staff())',item.name);
    execute format('create policy change_staff on public.%I for update to authenticated using (app_private.is_staff()) with check (app_private.is_staff())',item.name);
  end loop;
end $$;
-- An applicant keeps seeing the name of the intake they applied to after it closes.
create policy read_own_intake on public.admission_cycles for select to authenticated
  using (exists(select 1 from public.applications where cycle_id=admission_cycles.id and applicant_user_id=auth.user_id()));

create policy read_all on public.portal_settings for select to authenticated using (true);
create policy change_admin on public.portal_settings for update to authenticated using (app_private.has_role('admin')) with check (app_private.has_role('admin'));

create policy read_approved_or_staff on public.quotes for select to authenticated using (status='approved' or app_private.is_staff());
create policy add_staff on public.quotes for insert to authenticated with check (app_private.is_staff() and (status<>'approved' or app_private.has_role('admin')));
create policy change_staff on public.quotes for update to authenticated using (app_private.is_staff()) with check (app_private.is_staff() and (status<>'approved' or app_private.has_role('admin')));
create policy manage_own on public.quote_favorites for all to authenticated using (user_id=auth.user_id()) with check (user_id=auth.user_id());

-- Students and teaching
create policy read_own_or_staff on public.students for select to authenticated using (user_id=auth.user_id() or app_private.is_staff());
create policy read_own_or_staff on public.student_status_history for select to authenticated using (app_private.is_self_student(student_id) or app_private.is_staff());
create policy read_active on public.departments for select to authenticated using (active or app_private.is_staff());
create policy read_active on public.courses for select to authenticated using (active or app_private.is_staff());
create policy read_active on public.academic_years for select to authenticated using (status='active' or app_private.is_staff());
create policy read_published on public.announcements for select to authenticated using ((status='published' and published_at<=now()) or app_private.is_staff());
create policy read_class on public.course_offerings for select to authenticated using (app_private.is_staff() or app_private.teaches(id) or app_private.attends(id));
create policy read_class on public.timetable_events for select to authenticated using (app_private.is_staff() or app_private.teaches(offering_id) or app_private.attends(offering_id));
create policy read_class on public.assessment_components for select to authenticated using (app_private.is_staff() or app_private.teaches(offering_id) or app_private.attends(offering_id));
create policy read_class on public.attendance_sessions for select to authenticated using (app_private.is_staff() or app_private.teaches(offering_id) or app_private.attends(offering_id));
create policy read_class on public.lecturer_assignments for select to authenticated using (app_private.is_staff() or lecturer_user_id=auth.user_id() or app_private.attends(offering_id));
create policy read_class on public.class_enrolments for select to authenticated using (app_private.is_staff() or app_private.teaches(offering_id) or app_private.is_self_student(student_id));
create policy read_class on public.attendance_records for select to authenticated using (app_private.is_staff() or app_private.is_self_student(student_id)
  or exists(select 1 from public.attendance_sessions held where held.id=session_id and app_private.teaches(held.offering_id)));
-- Students see a grade only after the results of that class are published.
create policy read_published_grade on public.grades for select to authenticated using (app_private.is_staff()
  or exists(select 1 from public.assessment_components part where part.id=assessment_id and app_private.teaches(part.offering_id))
  or (app_private.is_self_student(student_id) and exists(select 1 from public.assessment_components part
    join public.result_publications result on result.offering_id=part.offering_id and result.status='published' where part.id=assessment_id)));
create policy read_class on public.result_publications for select to authenticated using (app_private.is_staff() or app_private.teaches(offering_id) or app_private.attends(offering_id));

do $$
declare name text;
begin
  foreach name in array array['academic_years','announcements','class_enrolments','course_offerings','courses','departments',
    'lecturer_assignments','result_publications','timetable_events','assessment_components','attendance_sessions','attendance_records','grades'] loop
    execute format('create policy manage_staff on public.%I for all to authenticated using (app_private.is_staff()) with check (app_private.is_staff())',name);
  end loop;
end $$;
create policy record_attendance on public.attendance_sessions for all to authenticated using (app_private.teaches(offering_id)) with check (app_private.teaches(offering_id));
create policy record_attendance on public.attendance_records for all to authenticated
  using (exists(select 1 from public.attendance_sessions held where held.id=session_id and app_private.teaches(held.offering_id)))
  with check (exists(select 1 from public.attendance_sessions held where held.id=session_id and app_private.teaches(held.offering_id)));
create policy enter_grades on public.grades for all to authenticated
  using (exists(select 1 from public.assessment_components part where part.id=assessment_id and app_private.teaches(part.offering_id)))
  with check (exists(select 1 from public.assessment_components part where part.id=assessment_id and app_private.teaches(part.offering_id)));
