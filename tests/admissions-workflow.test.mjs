import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createDatabase } from "./support/database.mjs";

let database;
let registrar;
let admin;
let finance;
let counter = 0;

before(async () => {
  database = await createDatabase();
  registrar = await database.makeStaff("registrar@example.test", "registrar");
  admin = await database.makeStaff("admin@example.test", "admin");
  finance = await database.makeStaff("finance@example.test", "finance");
  await setIntake("open");
  await saveSetting("pledge_text", "Approved test wording");
});
after(() => database.close());

const setIntake = (status) => database.as(registrar.userId, "update public.admission_cycles set status=$1", [status]);
const saveSetting = (key, value) => database.as(admin.userId, "update public.portal_settings set value=$2 where key=$1 returning key", [key, value]);
const newApplicant = (options) => database.signUp(`applicant${(counter += 1)}@example.test`, options);

const complete = (person, step, data = {}) =>
  database.as(person.userId, "select public.complete_application_step($1,$2,$3)", [person.applicationId, step, data]);
const submit = (person) => database.as(person.userId, "select public.submit_application($1)", [person.applicationId]);
const blockers = (person) => database.as(person.userId, "select * from public.application_blockers($1)", [person.applicationId]);
const setStatus = (staff, person, status, note = null) =>
  database.as(staff.userId, "select public.admin_set_application_status($1,$2,$3)", [person.applicationId, status, note]);
const application = (person) => database.one("select * from public.applications where id=$1", [person.applicationId]);
const emailsTo = async (person) => (await database.rows("select template_key from public.email_outbox where recipient=$1", [person.email])).map((mail) => mail.template_key);

async function chooseCourse(person, programme = "DIP-TH") {
  await complete(person, "pick_course", await database.one(
    "select (select id from public.campuses where code='KUM') as campus_id, (select id from public.programmes where code=$1) as programme_id", [programme]));
}

const addDocument = (person, kind) => database.one(
  `insert into public.application_documents(application_id,kind,object_key,original_filename,content_type,size_bytes)
   values($1,$2,gen_random_uuid()::text,'file.pdf','application/pdf',100) returning id`, [person.applicationId, kind]);

const beginPayment = (person) => database.one("select * from app_private.begin_payment($1,'test')", [person.applicationId]);
const settle = async (payment, { ok = true, amount = payment.amount_minor, event = crypto.randomUUID() } = {}) =>
  (await database.one("select app_private.settle_payment($1,$2,$3,'XAF',$4) as result", [payment.id, ok, amount, event])).result;

const referees = (...kinds) => ({
  referees: kinds.map((kind, index) => ({ kind, name: `Referee ${index}`, email: `referee${index}@example.test`, phone: "+237611111111" })),
});
const diplomaReferees = () => referees("Pastor", "Church leader", "Association/Field");

/** Fills in everything an applicant must do for a Diploma application. */
async function finishEverything(person) {
  await chooseCourse(person);
  await complete(person, "personal_information", {
    first_name: "Grace", last_name: "Ngwa", date_of_birth: "1998-04-02", gender: "Female", nationality: "Cameroonian",
    id_card_number: "123", address: "Kumba", phone: "+237600000000", emergency_contact: "Paul +237622222222",
  });
  await complete(person, "education", { entries: [{ institution: "GBHS Kumba", qualification: "GCE O Level", year: 2016, grade: "B" }] });
  await complete(person, "referees", diplomaReferees());
  await database.db.query("update public.referees set invitation_status='responded' where application_id=$1", [person.applicationId]);
  for (const kind of ["qualifying_certificate", "birth_certificate", "passport_photo", "medical_form"]) await addDocument(person, kind);
  await complete(person, "credential_uploads");
  await complete(person, "medical_clearance");
  await complete(person, "ministerial_interest", { areas: ["Teaching"] });
  await complete(person, "marital_status", { status: "Single" });
  await complete(person, "pledge", { agreed: true, signature: "Grace Ngwa" });
  await complete(person, "christian_experience", { testimony: "a", call_to_ministry: "b", church: "c", pastor: "d", years: 4, baptism: "e" });
  await complete(person, "finance", { source: "Self" });
  assert.equal(await settle(await beginPayment(person)), "paid");
}

test("an applicant can go from sign-up to enrolled student", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  assert.deepEqual(await blockers(person), []);
  await submit(person);
  await setStatus(registrar, person, "under_review");
  await setStatus(registrar, person, "admitted");
  const [{ number }] = await database.as(registrar.userId, "select public.admin_suggest_matricule($1) as number", [person.applicationId]);
  assert.match(number, /^CBTS\/\d\d\/KUM\/0001$/);
  await database.as(registrar.userId, "select public.admin_enrol_student($1,$2)", [person.applicationId, number]);
  assert.equal((await application(person)).status, "enrolled");
  assert.deepEqual(await database.as(person.userId, "select matricule from public.students"), [{ matricule: number }]);
  assert.deepEqual(await emailsTo(person), ["payment_received", "application_submitted", "status_changed", "status_changed", "student_enrolled"]);
  await assert.rejects(database.as(registrar.userId, "select public.admin_enrol_student($1,'CBTS/26/KUM/0099')", [person.applicationId]), /Only an admitted/);
});

test("an unfinished application cannot be submitted, and the applicant sees why", async () => {
  const person = await newApplicant({ verified: false });
  await assert.rejects(submit(person), /Confirm your email/);
  const steps = (await blockers(person)).map((item) => item.step_key);
  assert.ok(steps.includes("pick_course") && steps.includes("payment"));
});

test("opening the portal twice gives one application, and a closed intake gives none", async () => {
  const person = await newApplicant();
  assert.deepEqual(await database.as(person.userId, "select public.start_application() as id"), [{ id: person.applicationId }]);
  await setIntake("closed");
  assert.equal((await newApplicant()).applicationId, null);
  await assert.rejects(submit(person), /intake are closed/);
  await setIntake("open");
});

test("staff who open the applicant portal do not become applicants", async () => {
  assert.deepEqual(await database.as(registrar.userId, "select public.start_application() as id"), [{ id: null }]);
});

test("nobody can mark the fee, the exam or a whole section as done from the browser", async () => {
  const person = await newApplicant();
  await assert.rejects(complete(person, "payment"), /bursary/);
  await assert.rejects(complete(person, "entrance_exam"), /by staff/);
  const write = (step, status) => database.as(person.userId,
    "insert into public.application_step_progress(application_id,step_key,status) values($1,$2,$3)", [person.applicationId, step, status]);
  await assert.rejects(write("finance", "complete"), /row-level security/);
  await assert.rejects(write("payment", "in_progress"), /row-level security/);
  await write("finance", "in_progress");
  await assert.rejects(database.as(person.userId, "select app_private.begin_payment($1,'x')", [person.applicationId]), /permission denied/);
});

test("removing a document after completing the section blocks submission again", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  await database.db.query("delete from public.application_documents where application_id=$1 and kind='birth_certificate'", [person.applicationId]);
  await assert.rejects(submit(person), /Birth certificate/);
});

test("a rejected document has to be replaced", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  const photo = await database.one("select id from public.application_documents where application_id=$1 and kind='passport_photo'", [person.applicationId]);
  const reject = (note) => database.as(registrar.userId, "select public.admin_review_document($1,'rejected',$2)", [photo.id, note]);
  await assert.rejects(reject(""), /why/);
  await reject("The photo is blurred.");
  await assert.rejects(submit(person), /Passport photo/);
  await addDocument(person, "passport_photo");
  await submit(person);
});

test("a programme without a published document list cannot be completed by accident", async () => {
  const person = await newApplicant();
  await chooseCourse(person, "MA");
  await database.db.query("update public.programme_requirements set active=false where programme_id=(select id from public.programmes where code='MA')");
  await assert.rejects(complete(person, "credential_uploads"), /not published/);
  await database.db.query("update public.programme_requirements set active=true");
});

test("married applicants also need a marriage certificate", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  await assert.rejects(complete(person, "marital_status", { status: "Married" }), /Spouse/);
  await complete(person, "marital_status", { status: "Married", spouse_name: "Paul" });
  await assert.rejects(submit(person), /Marriage certificate/);
});

test("editing referees never deletes a recommendation that has arrived", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  await complete(person, "referees", diplomaReferees());
  const pastor = await database.one("select id from public.referees where application_id=$1 and relationship='Pastor'", [person.applicationId]);
  await database.one("select * from app_private.create_referee_invite($1,'hash-1')", [pastor.id]);
  assert.equal((await database.one("select app_private.submit_recommendation('hash-1','Good') as ok")).ok, true);
  assert.equal((await database.one("select app_private.submit_recommendation('hash-1','Again') as ok")).ok, false, "a link works once");
  const edited = diplomaReferees();
  edited.referees[0].email = "new-pastor@example.test";
  await complete(person, "referees", edited);
  assert.ok(await database.one("select 1 from public.referee_responses where referee_id=$1", [pastor.id]));
  assert.deepEqual(await database.as(person.userId, "select * from public.referee_responses"), [], "the applicant cannot read it");
});

test("each referee is emailed once until the link expires", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const queued = async () => (await database.one(`select count(*)::int as n from public.email_outbox mail
    join public.referees referee on referee.id::text=mail.payload->>'referee_id' where referee.application_id=$1`, [person.applicationId])).n;
  await complete(person, "referees", diplomaReferees());
  await complete(person, "referees", diplomaReferees());
  assert.equal(await queued(), 3);
});

test("applicants cannot recommend themselves or leave out a required referee", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const own = diplomaReferees();
  own.referees[0].email = person.email.toUpperCase();
  await assert.rejects(complete(person, "referees", own), /own referee/);
  await assert.rejects(complete(person, "referees", referees("Pastor")), /Add this referee/);
});

test("payment confirmation is repeatable and never accepts too little", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const first = await beginPayment(person);
  await assert.rejects(beginPayment(person), /payments_one_open/);
  assert.equal(await settle(first, { amount: 100 }), "mismatch");
  assert.equal(await settle(first, { ok: false }), "failed");
  await chooseCourse(person, "MA");
  const second = await beginPayment(person);
  assert.equal(Number(second.amount_minor), 20000, "the fee follows the programme");
  assert.equal(await settle(second, { event: "same" }), "paid");
  assert.equal(await settle(second, { event: "same" }), "paid");
  assert.equal((await database.one("select count(*)::int as n from public.payment_events where provider_event_id='same'")).n, 1);
  await assert.rejects(chooseCourse(person), /already paid/);
});

test("the bursary can record a fee once per receipt", async () => {
  const [person, other] = [await newApplicant(), await newApplicant()];
  for (const each of [person, other]) await chooseCourse(each);
  const record = (staff, who, receipt) => database.as(staff.userId, "select public.admin_record_bursary_payment($1,$2)", [who.applicationId, receipt]);
  await assert.rejects(record(person, person, "R-1"), /Staff access/);
  await record(finance, person, "R-1");
  assert.ok(!(await blockers(person)).some((item) => item.step_key === "payment"));
  await assert.rejects(record(finance, other, "r-1 "), /already recorded/);
});

test("a second payment for the same fee is kept and reported, not hidden", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const online = await beginPayment(person);
  await database.as(finance.userId, "select public.admin_record_bursary_payment($1,'R-2')", [person.applicationId]);
  assert.equal(await settle(online), "paid");
  assert.ok(await database.one("select 1 from public.audit_events where action='payment.duplicate' and entity_id=$1", [online.id]));
  assert.equal((await emailsTo(person)).filter((name) => name === "payment_received").length, 1);
});

test("changing programme drops an unfinished payment, and late money is reported", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const old = await beginPayment(person);
  await chooseCourse(person, "MA");
  assert.equal(await settle(old), "mismatch");
  assert.equal(await settle(await beginPayment(person)), "paid");
});

test("a new fee applies until someone pays", async () => {
  const person = await newApplicant();
  await chooseCourse(person, "BA");
  assert.equal(await settle(await beginPayment(person), { ok: false }), "failed");
  const change = (amount) => database.as(registrar.userId, "update public.fee_schedules set amount_minor=$1 where programme_id=(select id from public.programmes where code='BA')", [amount]);
  await change(16000);
  assert.equal(Number((await beginPayment(person)).amount_minor), 16000);
  await assert.rejects(change(0), /not_free/);
  await change(15000);
});

test("nobody can use referee requests to email many strangers", async () => {
  const person = await newApplicant();
  await chooseCourse(person);
  const many = { referees: Array.from({ length: 7 }, (_, index) => ({ kind: "Pastor", name: "A", email: `a${index}@example.test`, phone: "1" })) };
  await assert.rejects(complete(person, "referees", many), /up to six/);
  const round = (number) => ({ referees: diplomaReferees().referees.map((entry) => ({ ...entry, email: `${number}${entry.email}` })) });
  for (let number = 0; number < 4; number += 1) await complete(person, "referees", round(number));
  await assert.rejects(complete(person, "referees", round(4)), /tomorrow/);
});

test("people with an exam place hear about changes, once per change", async () => {
  const person = await newApplicant();
  const [session] = await database.as(registrar.userId, `insert into public.entrance_exam_sessions(cycle_id,name,starts_at,ends_at,location)
    select id,'July exam','2027-07-01 09:00+01','2027-07-01 12:00+01','Kumba' from public.admission_cycles limit 1 returning id`);
  await database.as(registrar.userId, "select public.admin_save_exam_result($1,$2,'pending')", [person.applicationId, session.id]);
  const update = (change) => database.as(registrar.userId, `update public.entrance_exam_sessions set ${change} where id=$1`, [session.id]);
  await update("name='July exam, Kumba'");
  await update("location='Ndu'");
  await update("status='cancelled'");
  assert.deepEqual(await emailsTo(person), ["exam_scheduled", "exam_changed", "exam_cancelled"]);
});

test("the exam blocks submission only when staff turn that rule on", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  await saveSetting("exam_required_before_submission", "true");
  await assert.rejects(submit(person), /entrance exam/);
  const [session] = await database.as(registrar.userId, `insert into public.entrance_exam_sessions(cycle_id,name,starts_at,ends_at,location)
    select id,'June exam','2027-06-01 09:00+01','2027-06-01 12:00+01','Kumba' from public.admission_cycles returning id`);
  const save = (outcome, score) => database.as(registrar.userId, "select public.admin_save_exam_result($1,$2,$3,$4)", [person.applicationId, session.id, outcome, score]);
  await save("pending", null);
  await assert.rejects(submit(person), /entrance exam/);
  await assert.rejects(save("pass", null), /score/);
  await save("pass", 72);
  assert.equal(Number((await database.as(person.userId, "select score from public.entrance_exam_results"))[0].score), 72);
  await submit(person);
  await saveSetting("exam_required_before_submission", "false");
});

test("nobody can sign a pledge that has not been published", async () => {
  const person = await newApplicant();
  await saveSetting("pledge_text", "");
  await assert.rejects(complete(person, "pledge", { agreed: true, signature: "Grace" }), /not published/);
  await saveSetting("pledge_text", "Approved test wording");
  await complete(person, "pledge", { agreed: true, signature: "Grace" });
  const saved = await database.one("select data from public.application_step_progress where application_id=$1 and step_key='pledge'", [person.applicationId]);
  assert.equal(saved.data.signed_text, "Approved test wording");
});

test("staff status changes follow the allowed path and explain bad news", async () => {
  const person = await newApplicant();
  await assert.rejects(setStatus(registrar, person, "admitted"), /not allowed/);
  await finishEverything(person);
  await submit(person);
  await assert.rejects(setStatus(registrar, person, "awaiting_information"), /note is required/);
  await setStatus(registrar, person, "awaiting_information", "Please replace your transcript.");
  assert.equal((await application(person)).status_note, "Please replace your transcript.");
  await setIntake("closed");
  await submit(person); // A returned application can come back after the deadline.
  await setIntake("open");
});

test("the staff buttons offer exactly the changes that the database allows", async () => {
  const { statusChanges } = await import("../src/features/staff/status-changes.ts");
  for (const [from, changes] of Object.entries(statusChanges)) {
    const { allowed } = await database.one("select app_private.allowed_status_changes($1) as allowed", [from]);
    assert.deepEqual(changes.map((change) => change.to), allowed, `changes from ${from}`);
  }
});

test("applicants see only their own records and cannot promote themselves", async () => {
  const [person, stranger] = [await newApplicant(), await newApplicant()];
  const as = (sql, params) => database.as(person.userId, sql, params);
  assert.deepEqual(await as("select id from public.applications"), [{ id: person.applicationId }]);
  assert.equal((await as("select user_id from public.user_profiles")).length, 1);
  await assert.rejects(as("select * from public.application_blockers($1)", [stranger.applicationId]), /not available/);
  await assert.rejects(as("update public.applications set status='admitted'"), /permission denied/);
  await assert.rejects(as("insert into public.user_role_assignments(user_id,role_code) values($1,'admin')", [person.userId]), /permission denied/);
  await assert.rejects(as("select * from public.admin_list_applications()"), /Staff access/);
  await assert.rejects(as("select public.admin_set_staff_role($1,'admin',true)", [person.email]), /Administrator/);
  await assert.rejects(setStatus(person, person, "submitted"), /Staff access/);
  await assert.rejects(as("select * from public.referee_invites"), /permission denied/);
  assert.deepEqual(await as("update public.fee_schedules set amount_minor=1 returning id"), []);
  assert.deepEqual(await as("select * from public.email_outbox"), []);
});

test("every table is protected, and every table has at least one rule", async () => {
  const open = await database.rows("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
  assert.deepEqual(open, []);
  const silent = await database.rows(`select tablename from pg_tables where schemaname='public' and tablename not in (select tablename from pg_policies)`);
  assert.deepEqual(silent.map((table) => table.tablename), ["referee_invites"], "only invites are closed to everyone");
});

test("administrators manage staff access, and cannot lock themselves out", async () => {
  const person = await newApplicant();
  const set = (staff, email, role, enabled) => database.as(staff.userId, "select public.admin_set_staff_role($1,$2,$3)", [email, role, enabled]);
  await assert.rejects(set(registrar, person.email, "registrar", true), /Administrator/);
  await set(admin, person.email, "finance", true);
  assert.equal((await database.as(admin.userId, "select * from public.admin_list_staff()")).filter((row) => row.email === person.email).length, 1);
  await assert.rejects(set(admin, admin.email, "admin", false), /your own/);
  await assert.rejects(set(admin, "nobody@example.test", "registrar", true), /Nobody has an account/);
});

test("changes to fees are recorded with the person who made them", async () => {
  await database.as(registrar.userId, "update public.fee_schedules set amount_minor=amount_minor");
  const event = await database.one("select * from public.audit_events where entity_type='fee_schedules' and actor_user_id is not null");
  assert.equal(event.actor_user_id, registrar.userId);
});

test("only an administrator can approve a verse", async () => {
  const add = (staff, status) => database.as(staff.userId,
    "insert into public.quotes(text,source,translation,category,status) values('Text','Psalm 24:1','KJV','biblical',$1)", [status]);
  await add(registrar, "draft");
  await assert.rejects(add(registrar, "approved"), /row-level security/);
  await add(admin, "approved");
});

test("a new intake starts with the fees and requirements of the last one", async () => {
  const [next] = await database.as(registrar.userId, "insert into public.admission_cycles(code,label) values('2027-2028','2027/2028 Admissions') returning id");
  await database.as(registrar.userId, "select public.admin_copy_intake_setup($1)", [next.id]);
  assert.equal((await database.one("select count(*)::int as n from public.fee_schedules where cycle_id=$1", [next.id])).n, 3);
});

test("staff find an application by name, number and old matricule", async () => {
  const person = await newApplicant();
  await finishEverything(person);
  await submit(person);
  await setStatus(registrar, person, "under_review");
  await setStatus(registrar, person, "admitted");
  await database.as(registrar.userId, "select public.admin_enrol_student($1,'CBTS/26/KUM/0500')", [person.applicationId]);
  await database.as(registrar.userId, "select public.admin_correct_matricule($1,'CBTS/26/KUM/0501','Typing error')", [person.applicationId]);
  const [{ next }] = await database.as(registrar.userId, "select public.admin_suggest_matricule($1) as next", [person.applicationId]);
  assert.equal(next, "CBTS/26/KUM/0502", "a corrected number is never offered again");
  const find = async (text) => (await database.as(finance.userId, "select id from public.admin_list_applications($1)", [text])).map((row) => row.id);
  for (const text of ["KUM/0500", "kum/0501", (await application(person)).application_number, person.email]) assert.deepEqual(await find(text), [person.applicationId]);
  assert.ok((await find("ngwa")).length > 1);
});

test("emails are claimed once, retried after a failure, and given up after five attempts", async () => {
  await database.db.query("delete from public.email_outbox");
  await database.db.query("select app_private.queue_email('a@example.test','status_changed','{}')");
  const claim = () => database.rows("select * from app_private.claim_emails(10)");
  const [mail] = await claim();
  assert.deepEqual(await claim(), []);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await database.one("select app_private.finish_email($1,'refused')", [mail.id]);
    assert.deepEqual(await claim(), [], "it waits before trying again");
    await database.db.query("update public.email_outbox set next_attempt_at=now()");
    if (attempt < 5) assert.equal((await claim()).length, 1);
  }
  assert.equal((await database.one("select status from public.email_outbox")).status, "failed");
});
