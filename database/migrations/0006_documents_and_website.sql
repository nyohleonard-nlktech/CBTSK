-- Admission letters, transcripts, and the website pages that staff edit themselves.
--
-- Contents
--   1. Letters and transcripts
--   2. Website content
--   3. Access

-- ---------------------------------------------------------------------------
-- 1. Letters and transcripts
-- ---------------------------------------------------------------------------

alter table public.portal_settings drop constraint portal_settings_key_check;
alter table public.portal_settings add constraint portal_settings_key_check check (key in ('pledge_text','exam_required_before_submission',
  'letter_text','letter_signatory_name','letter_signatory_title','transcript_signatory_name','transcript_signatory_title','transcript_note','library_text'));
insert into public.portal_settings(key,value) values
  ('letter_text','We are pleased to inform you that you have been admitted to study at Cameroon Baptist Theological Seminary, {campus}.

Programme: {programme}
Study period: {calendar}
Intake: {intake}

Please report to the seminary on {report_date} with the original copies of your documents, to complete your registration.

We congratulate you, and we pray that God will prepare you here for faithful service.'),
  ('letter_signatory_name',''),('letter_signatory_title',''),('transcript_signatory_name',''),('transcript_signatory_title',''),
  ('transcript_note',''),('library_text','');

-- content is a copy of everything on the paper, so a later change of a name, mark or setting never rewrites an issued document.
create table public.issued_documents(
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('admission_letter','transcript')),
  number text not null unique,
  verify_code text not null unique default upper(left(replace(gen_random_uuid()::text,'-',''),12)),
  application_id uuid references public.applications(id),
  student_id uuid references public.students(id),
  content jsonb not null,
  issued_by text not null references public.user_profiles(user_id),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_reason text,
  constraint issued_documents_owner check ((kind='admission_letter')=(application_id is not null) and (kind='transcript')=(student_id is not null))
);
create unique index issued_documents_one_letter on public.issued_documents(application_id) where revoked_at is null;
create index issued_documents_student on public.issued_documents(student_id);
create sequence public.letter_number_seq;
create sequence public.transcript_number_seq;

create or replace function app_private.calendar_words(p_calendar_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select name||' ('||to_char(make_date(2000,start_month,1),'FMMonth')||' to '||to_char(make_date(2000,end_month,1),'FMMonth')||')' from public.study_calendars where id=p_calendar_id;
$$;

create or replace function public.admin_issue_letter(p_application_id uuid,p_report_on date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  app public.applications;
  details record;
  body text := app_private.setting('letter_text');
  issued uuid;
begin
  perform app_private.require_staff();
  select * into app from public.applications where id=p_application_id for update;
  if app.id is null or app.status not in ('admitted','enrolled') then raise exception 'Only an admitted applicant gets a letter' using errcode='22023'; end if;
  if p_report_on is null then raise exception 'Choose the day to report' using errcode='22023'; end if;
  if coalesce(app_private.setting('letter_signatory_name'),'')='' or coalesce(app_private.setting('letter_signatory_title'),'')='' or coalesce(body,'')='' then
    raise exception 'An administrator must first add the wording and who signs, under Settings' using errcode='22023';
  end if;
  if exists(select 1 from public.issued_documents where application_id=app.id and revoked_at is null) then
    raise exception 'This applicant already has a letter. Cancel it first.' using errcode='22023';
  end if;
  select person.display_name as name,programme.name as programme,campus.name as campus,cycle.label as intake,
      coalesce(app_private.calendar_words(coalesce(app.calendar_id,app_private.default_calendar())),'') as calendar,
      (select step.data->>'address' from public.application_step_progress step where step.application_id=app.id and step.step_key='personal_information') as address
    into details from public.user_profiles person join public.programmes programme on programme.id=app.programme_id
    join public.campuses campus on campus.id=app.campus_id join public.admission_cycles cycle on cycle.id=app.cycle_id where person.user_id=app.applicant_user_id;
  body := replace(replace(replace(replace(replace(replace(body,'{name}',details.name),'{programme}',details.programme),'{campus}',details.campus),
    '{calendar}',details.calendar),'{intake}',details.intake),'{report_date}',to_char(p_report_on,'FMDD FMMonth YYYY'));
  insert into public.issued_documents(kind,number,application_id,issued_by,content)
    values('admission_letter','ADM/'||to_char(now(),'YYYY')||'/'||lpad(nextval('public.letter_number_seq')::text,4,'0'),app.id,auth.user_id(),
      jsonb_build_object('name',details.name,'address',details.address,'programme',details.programme,'campus',details.campus,'calendar',details.calendar,'intake',details.intake,
        'application_number',app.application_number,'report_on',p_report_on,'body',body,
        'signatory_name',app_private.setting('letter_signatory_name'),'signatory_title',app_private.setting('letter_signatory_title'))) returning id into issued;
  perform app_private.audit('letter.issue','issued_document',issued::text);
  perform app_private.queue_applicant_email(app.id,'letter_ready');
  return issued;
end $$;

create or replace function public.admin_issue_transcript(p_student_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  details record;
  courses jsonb;
  issued uuid;
begin
  perform app_private.require_staff();
  if coalesce(app_private.setting('transcript_signatory_name'),'')='' or coalesce(app_private.setting('transcript_signatory_title'),'')='' then
    raise exception 'An administrator must first add who signs, under Settings' using errcode='22023';
  end if;
  select student.id,person.display_name as name,student.matricule,programme.name as programme,campus.name as campus,student.enrolled_on,student.status,
      app_private.calendar_words(student.calendar_id) as calendar,
      (select step.data->>'date_of_birth' from public.application_step_progress step where step.application_id=student.source_application_id and step.step_key='personal_information') as date_of_birth
    into details from public.students student join public.user_profiles person on person.user_id=student.user_id
    join public.programmes programme on programme.id=student.programme_id join public.campuses campus on campus.id=student.campus_id where student.id=p_student_id;
  if details.id is null then raise exception 'Student not found' using errcode='22023'; end if;
  select jsonb_agg(to_jsonb(result) order by result.position) into courses from (select *,row_number() over() as position from public.student_results(p_student_id)) result;
  if courses is null then raise exception 'This student has no published results yet' using errcode='22023'; end if;
  insert into public.issued_documents(kind,number,student_id,issued_by,content)
    values('transcript','TRN/'||to_char(now(),'YYYY')||'/'||lpad(nextval('public.transcript_number_seq')::text,4,'0'),details.id,auth.user_id(),
      jsonb_build_object('name',details.name,'matricule',details.matricule,'programme',details.programme,'campus',details.campus,'calendar',details.calendar,
        'date_of_birth',details.date_of_birth,'enrolled_on',details.enrolled_on,'student_status',details.status,'courses',courses,
        'scale',(select coalesce(jsonb_agg(jsonb_build_object('letter',letter,'minimum',minimum,'points',points,'passed',passed) order by minimum desc),'[]') from public.grade_bands),
        'note',app_private.setting('transcript_note'),
        'signatory_name',app_private.setting('transcript_signatory_name'),'signatory_title',app_private.setting('transcript_signatory_title'))) returning id into issued;
  perform app_private.audit('transcript.issue','issued_document',issued::text);
  return issued;
end $$;

create or replace function public.admin_revoke_document(p_document_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_staff();
  if nullif(trim(p_reason),'') is null then raise exception 'Give a reason' using errcode='22023'; end if;
  update public.issued_documents set revoked_at=now(),revoked_reason=trim(p_reason) where id=p_document_id and revoked_at is null;
  if not found then raise exception 'This document is already cancelled' using errcode='22023'; end if;
  perform app_private.audit('document.revoke','issued_document',p_document_id::text,p_reason);
end $$;

-- When an admission is reopened, the letter no longer tells the truth.
create or replace function app_private.revoke_letter_on_reopen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.issued_documents set revoked_at=now(),revoked_reason='The admission was reopened' where application_id=new.id and revoked_at is null;
  return null;
end $$;
create trigger revoke_letter_on_reopen after update of status on public.applications for each row
  when (old.status='admitted' and new.status='under_review') execute function app_private.revoke_letter_on_reopen();

-- For the public "check a document" page. The website's server calls it; the code on the paper is the only key.
create or replace function app_private.verify_document(p_code text)
returns table(kind text,number text,name text,programme text,issued_at timestamptz,revoked boolean)
language sql stable security definer set search_path = '' as $$
  select kind,number,content->>'name',content->>'programme',issued_at,revoked_at is not null from public.issued_documents
    where verify_code=upper(regexp_replace(p_code,'[^A-Za-z0-9]','','g'));
$$;

-- ---------------------------------------------------------------------------
-- 2. Website content
-- ---------------------------------------------------------------------------

create table public.site_photos(
  id uuid primary key default gen_random_uuid(),
  object_key text not null unique,
  content_type text not null,
  uploaded_by text not null references public.user_profiles(user_id),
  uploaded_at timestamptz not null default now()
);
create table public.site_people(
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('leadership','faculty')),
  name text not null check (length(trim(name)) between 1 and 120),
  role text not null check (length(trim(role)) between 1 and 160),
  qualifications text,
  bio text,
  photo_id uuid references public.site_photos(id),
  position integer not null default 100,
  published boolean not null default true
);
create table public.news_posts(
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(trim(title)) between 1 and 160),
  summary text,
  body text not null check (length(trim(body))>0),
  photo_id uuid references public.site_photos(id),
  published boolean not null default false,
  published_on date not null default current_date
);
create table public.calendar_events(
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  starts_on date not null,
  ends_on date,
  calendar_id uuid references public.study_calendars(id),
  note text,
  published boolean not null default true,
  constraint calendar_events_dates check (ends_on is null or ends_on>=starts_on)
);
create table public.library_items(
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 200),
  author text,
  kind text not null default 'book' check (kind in ('book','journal','thesis','online')),
  location text,
  url text check (url ~* '^https?://'),
  published boolean not null default true
);

-- ---------------------------------------------------------------------------
-- 3. Access
-- ---------------------------------------------------------------------------
-- Visitors have no database access. The website's own server reads what is published.

do $$
declare name text;
begin
  foreach name in array array['issued_documents','site_photos','site_people','news_posts','calendar_events','library_items'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anonymous, authenticated', name);
    execute format('grant select on public.%I to authenticated', name);
  end loop;
  foreach name in array array['site_people','news_posts','calendar_events','library_items'] loop
    execute format('grant insert,update on public.%I to authenticated', name);
    execute format('create policy manage_staff on public.%I for all to authenticated using (app_private.is_staff()) with check (app_private.is_staff())', name);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function app_private.audit_list_change()', name);
  end loop;
end $$;
create policy read_staff on public.site_photos for select to authenticated using (app_private.is_staff());
create policy read_own_letter_or_staff on public.issued_documents for select to authenticated
  using (app_private.is_staff() or (kind='admission_letter' and revoked_at is null and app_private.owns_application(application_id)));
create policy change_library_text on public.portal_settings for update to authenticated
  using (key='library_text' and app_private.is_staff()) with check (key='library_text' and app_private.is_staff());

revoke all on public.letter_number_seq,public.transcript_number_seq from public, anonymous, authenticated;
revoke all on function app_private.calendar_words(uuid),app_private.revoke_letter_on_reopen(),app_private.verify_document(text) from public, anonymous, authenticated;
do $$
declare name text;
begin
  foreach name in array array['admin_issue_letter(uuid,date)','admin_issue_transcript(uuid)','admin_revoke_document(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anonymous', name);
    execute format('grant execute on function public.%s to authenticated', name);
  end loop;
end $$;
