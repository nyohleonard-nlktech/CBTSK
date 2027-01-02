-- Starting lists for a new database. Safe to run again: it never changes existing rows.
-- Programmes, fees, documents and referees follow the requirements published on the website
-- (src/content/admissions.ts). Staff can change everything under Staff > Settings.

insert into public.campuses(code,name) values ('KUM','CBTS Kumba Campus'),('NDU','CBTS Ndu Campus') on conflict(code) do nothing;

insert into public.programmes(code,name,qualification_level) values
  ('DIP-TH','Diploma in Theology','diploma'),
  ('BA','Bachelor of Arts','undergraduate'),
  ('MA','Master of Arts','postgraduate')
on conflict(code) do nothing;

-- Applications stay closed until staff set an intake to "open".
insert into public.admission_cycles(code,label,status) values ('2026-2027','2026/2027 Admissions','draft') on conflict(code) do nothing;

insert into public.fee_schedules(programme_id,cycle_id,fee_code,label,amount_minor,currency)
select programme.id,cycle.id,'application','Application fee',fee.amount,'XAF'
from (values ('DIP-TH',12000),('BA',15000),('MA',20000)) as fee(programme,amount)
join public.programmes programme on programme.code=fee.programme
join public.admission_cycles cycle on cycle.code='2026-2027'
on conflict do nothing;

insert into public.programme_requirements(programme_id,cycle_id,requirement_type,code,label,configuration)
select programme.id,cycle.id,need.type,need.code,need.label,case when need.married then '{"only_if_married":true}'::jsonb else '{}'::jsonb end
from (values
  ('DIP-TH','document','qualifying_certificate','O Level, C.Th. or Grade II certificate',false),
  ('DIP-TH','document','birth_certificate','Birth certificate',false),
  ('DIP-TH','document','passport_photo','Passport photo',false),
  ('DIP-TH','document','marriage_certificate','Marriage certificate',true),
  ('DIP-TH','referee','pastor','Pastor',false),
  ('DIP-TH','referee','church_leader','Church leader',false),
  ('DIP-TH','referee','association_field','Association/Field',false),
  ('BA','document','o_level_certificate','O Level certificate',false),
  ('BA','document','a_level_certificate','A Level certificate',false),
  ('BA','document','id_card','ID card',false),
  ('BA','document','passport_photo','Passport photo',false),
  ('BA','document','marriage_certificate','Marriage certificate',true),
  ('BA','referee','pastor','Pastor',false),
  ('BA','referee','church_leader','Church leader',false),
  ('BA','referee','association_field','Association/Field',false),
  ('MA','document','bachelor_degree','Bachelor’s degree',false),
  ('MA','document','official_transcript','Official transcript',false),
  ('MA','document','id_card','ID card',false),
  ('MA','document','passport_photo','Passport photo',false),
  ('MA','document','curriculum_vitae','Curriculum vitae',false),
  ('MA','document','marriage_certificate','Marriage certificate',true),
  ('MA','referee','church_leader','Church leader',false),
  ('MA','referee','colleague','Colleague',false),
  ('MA','referee','second_colleague','Second colleague',false),
  ('MA','referee','professional','Professional',false)
) as need(programme,type,code,label,married)
join public.programmes programme on programme.code=need.programme
join public.admission_cycles cycle on cycle.code='2026-2027'
on conflict do nothing;

insert into public.ministry_areas(name) values ('Pastoral ministry'),('Teaching'),('Chaplaincy'),('Missions'),('Administration') on conflict do nothing;

insert into public.quotes(text,source,translation,category,rights_note,status)
select verse.text,verse.source,'KJV','biblical','Public domain','approved'
from (values
  ('Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.','Proverbs 3:5-6'),
  ('Study to shew thyself approved unto God, a workman that needeth not to be ashamed, rightly dividing the word of truth.','2 Timothy 2:15'),
  ('Thy word is a lamp unto my feet, and a light unto my path.','Psalm 119:105'),
  ('And whatsoever ye do, do it heartily, as to the Lord, and not unto men;','Colossians 3:23'),
  ('I can do all things through Christ which strengtheneth me.','Philippians 4:13'),
  ('Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.','Joshua 1:9'),
  ('But watch thou in all things, endure afflictions, do the work of an evangelist, make full proof of thy ministry.','2 Timothy 4:5')
) as verse(text,source)
where not exists(select 1 from public.quotes);
