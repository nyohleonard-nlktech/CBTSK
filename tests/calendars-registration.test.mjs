import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createDatabase } from "./support/database.mjs";

let database, registrar, admin, finance, lecturer, programme, campus, regular, summer, year, term;
let counter = 0;
const call = (person, name, ...values) =>
  database.as(person.userId, `select * from public.${name}(${values.map((_, index) => `$${index + 1}`).join(",")})`, values);
const value = async (person, name, ...values) => Object.values((await call(person, name, ...values))[0])[0];

async function newYear(code, calendar, status = "active") {
  return (await database.as(registrar.userId, "insert into public.academic_years(code,label,status,calendar_id) values($1,$1,$2,$3) returning id", [code, status, calendar]))[0].id;
}
async function newTerm(yearId, { number = "1", min = 3, max = 6, approval = true, opens = "-1", closes = "1" } = {}) {
  return (await database.as(registrar.userId, `insert into public.academic_terms(academic_year_id,term,min_credits,max_credits,needs_approval,registration_opens_on,registration_closes_on)
    values($1,$2,$3,$4,$5,current_date+$6::int,current_date+$7::int) returning id`, [yearId, number, min, max, approval, opens, closes]))[0].id;
}
async function newStudent(calendar = regular) {
  const number = (counter += 1);
  const account = await database.one(`insert into neon_auth."user"(name,email,"emailVerified") values('Grace Ngwa',$1,true) returning id`, [`s${number}@example.test`]);
  const id = await value(registrar, "admin_add_student", "Grace", "Ngwa", `s${number}@example.test`, "", `REG/${1000 + number}`, programme.id, campus.id, 1, "2026-08-01", calendar);
  return { userId: account.id, id, matricule: `REG/${1000 + number}`, email: `s${number}@example.test` };
}
async function newClass(credits, { yearId = year, number = "1" } = {}) {
  const [course] = await database.as(registrar.userId, "insert into public.courses(code,title,credits) values($1,'Course',$2) returning id", [`C${(counter += 1)}`, credits]);
  return value(registrar, "admin_create_class", course.id, yearId, programme.id, campus.id, number, 1);
}
const enrolledIn = async (student) => (await database.rows("select offering_id from public.class_enrolments where student_id=$1 and status='enrolled'", [student.id])).map((row) => row.offering_id).sort();

before(async () => {
  database = await createDatabase();
  registrar = await database.makeStaff("registrar@example.test", "registrar");
  admin = await database.makeStaff("admin@example.test", "admin");
  finance = await database.makeStaff("finance@example.test", "finance");
  lecturer = await database.makeStaff("lecturer@example.test", "lecturer");
  await database.db.query("update public.admission_cycles set status='open'");
  programme = await database.one("select id from public.programmes where code='DIP-TH'");
  campus = await database.one("select id from public.campuses where code='KUM'");
  regular = (await database.one("select id from public.study_calendars")).id;
  summer = (await database.as(registrar.userId, "insert into public.study_calendars(name,start_month,end_month) values('Summer',6,9) returning id"))[0].id;
  year = await newYear("2026-2027", regular);
  term = await newTerm(year);
});
after(() => database.close());

test("each calendar has its own current year, but never two", async () => {
  const summerYear = await newYear("2027-SUMMER", summer);
  assert.ok(summerYear);
  await assert.rejects(newYear("2027-2028", regular), /academic_years_one_active/);
});

test("classes and fees reach only the students of the same calendar", async () => {
  const inRegular = await newStudent();
  const inSummer = await newStudent(summer);
  const classId = await newClass(3);
  await call(registrar, "admin_fill_class", classId);
  assert.ok((await enrolledIn(inRegular)).includes(classId));
  assert.deepEqual(await enrolledIn(inSummer), []);
  const [fee] = await database.as(finance.userId, "insert into public.school_fees(academic_year_id,programme_id,label,amount_minor) values($1,$2,'Tuition',50000) returning id", [year, programme.id]);
  await call(finance, "admin_charge_school_fee", fee.id);
  assert.equal((await database.rows("select 1 from public.invoices where student_user_id=$1", [inSummer.userId])).length, 0);
  assert.equal((await database.rows("select 1 from public.invoices where student_user_id=$1", [inRegular.userId])).length, 1);
  await database.db.query("update public.class_enrolments set status='dropped' where offering_id=$1", [classId]);
});

test("an applicant chooses a calendar when there is more than one, and keeps it as a student", async () => {
  const person = await database.signUp("applicant@example.test");
  const answers = { campus_id: campus.id, programme_id: programme.id };
  await assert.rejects(call(person, "complete_application_step", person.applicationId, "pick_course", answers), /when you want to study/);
  await call(person, "complete_application_step", person.applicationId, "pick_course", { ...answers, calendar_id: summer });
  await database.db.query("update public.applications set status='admitted' where id=$1", [person.applicationId]);
  await call(registrar, "admin_enrol_student", person.applicationId, "CAL/0001");
  assert.equal((await database.one("select calendar_id from public.students where matricule='CAL/0001'")).calendar_id, summer);
});

test("the credit limits of the semester are enforced", async () => {
  const student = await newStudent();
  const [small, medium, large] = [await newClass(2), await newClass(3), await newClass(4)];
  await assert.rejects(call(student, "submit_registration", term, [small]), /least for this semester is 3/);
  await assert.rejects(call(student, "submit_registration", term, [small, medium, large]), /9 credits. The most for this semester is 6/);
  await assert.rejects(call(student, "submit_registration", term, []), /at least one/);
  assert.equal(await value(student, "submit_registration", term, [small, large]), "submitted");
  assert.deepEqual(await enrolledIn(student), [], "nothing changes before approval");
  await assert.rejects(call(student, "admin_approve_registrations", term), /Staff access/);
  assert.ok(await value(registrar, "admin_approve_registrations", term) >= 1);
  assert.deepEqual(await enrolledIn(student), [small, large].sort());

  await call(student, "submit_registration", term, [medium]);
  const { id } = await database.one("select id from public.course_registrations where student_id=$1", [student.id]);
  await assert.rejects(call(registrar, "admin_decide_registration", id, false, ""), /what must change/);
  await call(registrar, "admin_decide_registration", id, true, null);
  assert.deepEqual(await enrolledIn(student), [medium], "an approved change replaces the earlier list");
});

test("registration needs an open window, the right calendar and an active student", async () => {
  const student = await newStudent();
  const classId = await newClass(3, { number: "2" });
  const closed = await newTerm(year, { number: "2", opens: "-9", closes: "-2" });
  await assert.rejects(call(student, "submit_registration", closed, [classId]), /not open/);
  const outsider = await newStudent(summer);
  const open = await newClass(3);
  await assert.rejects(call(outsider, "submit_registration", term, [open]), /Semester not found/);
  await assert.rejects(call(registrar, "submit_registration", term, [open]), /Only a student/);
  await call(registrar, "admin_update_student", student.id, 1, "deferred", "Away");
  await assert.rejects(call(student, "submit_registration", term, [open]), /active student/);
});

test("courses at the same time, or taken twice, are refused", async () => {
  const student = await newStudent();
  const [one, two] = [await newClass(3), await newClass(3)];
  await call(registrar, "admin_add_lessons", one, "2027-03-01 08:00+01", "2027-03-01 10:00+01", "Room 1");
  await call(registrar, "admin_add_lessons", two, "2027-03-01 09:00+01", "2027-03-01 11:00+01", "Room 2");
  await assert.rejects(call(student, "submit_registration", term, [one, two]), /same time/);
  const { course_id } = await database.one("select course_id from public.course_offerings where id=$1", [one]);
  const secondGroup = await value(registrar, "admin_create_class", course_id, year, programme.id, campus.id, "1", 1, "B");
  await assert.rejects(call(student, "submit_registration", term, [one, secondGroup]), /same course twice/);
  const [row] = (await call(student, "registration_classes", term)).filter((item) => item.offering_id === one);
  assert.equal(row.lesson_times, "Monday 08:00 to 10:00");
});

test("a class whose results are already sent stays in the registration", async () => {
  const student = await newStudent();
  const [done, other] = [await newClass(3), await newClass(3)];
  await call(registrar, "admin_set_class_lecturers", done, [lecturer.userId]);
  await call(registrar, "admin_set_class_student", done, student.matricule, true);
  const exam = await value(lecturer, "save_assessment", done, null, "Exam", 100, 20);
  await call(lecturer, "save_scores", exam, { [student.id]: 12 });
  await call(lecturer, "submit_results", done);
  await assert.rejects(call(student, "submit_registration", term, [other]), /already sent/);
  assert.equal(await value(student, "submit_registration", term, [done, other]), "submitted");
});

test("a semester can approve registrations by itself", async () => {
  const student = await newStudent(summer);
  const summerYear = (await database.one("select id from public.academic_years where code='2027-SUMMER'")).id;
  const automatic = await newTerm(summerYear, { approval: false, min: null });
  const classId = await newClass(1.5, { yearId: summerYear });
  assert.equal(await value(student, "submit_registration", automatic, [classId]), "approved");
  assert.deepEqual(await enrolledIn(student), [classId]);
});

test("students see only their own registration", async () => {
  const student = await newStudent();
  assert.deepEqual(await database.as(student.userId, "select * from public.course_registrations"), []);
  assert.deepEqual(await database.as(student.userId, "select * from public.course_registration_items"), []);
  await assert.rejects(call(student, "admin_list_registrations", term), /Staff access/);
  await assert.rejects(database.as(student.userId, "update public.academic_terms set max_credits=60 returning id").then((rows) => { if (!rows.length) throw new Error("no rows"); }), /no rows/);
  await assert.rejects(database.as(student.userId, "insert into public.course_registrations(student_id,term_id) values($1,$2)", [student.id, term]), /permission denied/);
});

test("an admission letter keeps its words, and is cancelled when the admission is reopened", async () => {
  const person = await database.signUp("letter@example.test");
  await call(person, "complete_application_step", person.applicationId, "pick_course", { campus_id: campus.id, programme_id: programme.id, calendar_id: regular });
  await assert.rejects(call(registrar, "admin_issue_letter", person.applicationId, "2027-08-02"), /Only an admitted/);
  await database.db.query("update public.applications set status='admitted' where id=$1", [person.applicationId]);
  await assert.rejects(call(registrar, "admin_issue_letter", person.applicationId, "2027-08-02"), /who signs/);
  for (const [key, text] of [["letter_signatory_name", "Dr A"], ["letter_signatory_title", "Registrar"]]) {
    await database.as(admin.userId, "update public.portal_settings set value=$2 where key=$1", [key, text]);
  }
  const id = await value(registrar, "admin_issue_letter", person.applicationId, "2027-08-02");
  await assert.rejects(call(registrar, "admin_issue_letter", person.applicationId, "2027-08-02"), /already has a letter/);
  const [letter] = await database.as(person.userId, "select * from public.issued_documents");
  assert.equal(letter.id, id);
  assert.match(letter.content.body, /Diploma in Theology[\s\S]*Regular \(August to May\)[\s\S]*2 August 2027/);
  assert.doesNotMatch(letter.content.body, /[{}]/);
  const stranger = await database.signUp("nosy@example.test");
  assert.deepEqual(await database.as(stranger.userId, "select * from public.issued_documents"), []);
  await assert.rejects(call(stranger, "admin_issue_letter", person.applicationId, "2027-08-02"), /Staff access/);

  const check = (code) => database.one("select * from app_private.verify_document($1)", [code]);
  assert.equal((await check(letter.verify_code.toLowerCase().replace(/(.{4})/g, "$1 "))).revoked, false);
  assert.equal(await check("WRONG"), undefined);
  await assert.rejects(database.as(person.userId, "select * from app_private.verify_document('x')"), /permission denied/);
  await call(registrar, "admin_set_application_status", person.applicationId, "under_review", "Checking again");
  assert.equal((await check(letter.verify_code)).revoked, true);
  assert.deepEqual(await database.as(person.userId, "select * from public.issued_documents"), []);
});

test("a transcript is a fixed copy of the published results", async () => {
  const student = await newStudent();
  for (const [key, text] of [["transcript_signatory_name", "Dr B"], ["transcript_signatory_title", "Registrar"]]) {
    await database.as(admin.userId, "update public.portal_settings set value=$2 where key=$1", [key, text]);
  }
  await assert.rejects(call(registrar, "admin_issue_transcript", student.id), /no published results/);
  const classId = await newClass(3);
  await call(registrar, "admin_set_class_lecturers", classId, [lecturer.userId]);
  await call(registrar, "admin_set_class_student", classId, student.matricule, true);
  const exam = await value(lecturer, "save_assessment", classId, null, "Exam", 100, 20);
  await call(lecturer, "save_scores", exam, { [student.id]: 15 });
  await call(lecturer, "submit_results", classId);
  await call(registrar, "admin_publish_results", classId);
  const id = await value(registrar, "admin_issue_transcript", student.id);
  await call(registrar, "admin_return_results", classId, "Wrong");
  const { content } = await database.one("select content from public.issued_documents where id=$1", [id]);
  assert.equal(content.courses.length, 1);
  assert.equal(Number(content.courses[0].mark), 75);
  assert.deepEqual(await database.as(student.userId, "select * from public.issued_documents"), [], "the office hands out transcripts");
  await assert.rejects(call(finance, "admin_issue_transcript", student.id), /Staff access/);
  await call(registrar, "admin_revoke_document", id, "Results changed");
  await assert.rejects(call(registrar, "admin_revoke_document", id, "Again"), /already cancelled/);
});

test("only staff change the website, and only administrators change who signs", async () => {
  const student = await newStudent();
  await assert.rejects(database.as(student.userId, "insert into public.news_posts(slug,title,body) values('x','X','X')"), /row-level security/);
  await assert.rejects(database.as(registrar.userId, "insert into public.library_items(title,url) values('Bad','javascript:alert(1)')"), /check constraint/);
  await database.as(registrar.userId, "update public.portal_settings set value='Open 8 to 4' where key='library_text'");
  await database.as(registrar.userId, "update public.portal_settings set value='Me' where key='letter_signatory_name'");
  assert.equal((await database.one("select value from public.portal_settings where key='library_text'")).value, "Open 8 to 4");
  assert.notEqual((await database.one("select value from public.portal_settings where key='letter_signatory_name'")).value, "Me");
});
