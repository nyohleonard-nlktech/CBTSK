import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createDatabase } from "./support/database.mjs";

let database;
let registrar;
let finance;
let admin;
let lecturer;
let otherLecturer;
let year;
let programme;
let campus;
let counter = 0;

const call = (person, name, ...values) =>
  database.as(person.userId, `select * from public.${name}(${values.map((_, index) => `$${index + 1}`).join(",")})`, values);
const value = async (person, name, ...values) => Object.values((await call(person, name, ...values))[0])[0];

before(async () => {
  database = await createDatabase();
  registrar = await database.makeStaff("registrar@example.test", "registrar");
  finance = await database.makeStaff("finance@example.test", "finance");
  admin = await database.makeStaff("admin@example.test", "admin");
  lecturer = await database.makeStaff("lecturer@example.test", "lecturer");
  otherLecturer = await database.makeStaff("other@example.test", "lecturer");
  await database.db.query("update public.admission_cycles set status='open'");
  [year] = await database.as(registrar.userId, "insert into public.academic_years(code,label,status) values('2026-2027','2026/2027','active') returning id");
  programme = await database.one("select id from public.programmes where code='DIP-TH'");
  campus = await database.one("select id from public.campuses where code='KUM'");
});
after(() => database.close());

/** An enrolled student. How people are admitted is tested in admissions-workflow.test.mjs. */
async function newStudent() {
  const person = await database.signUp(`student${(counter += 1)}@example.test`);
  const student = await database.one(`insert into public.students(user_id,source_application_id,matricule,programme_id,campus_id,admitted_on)
    values($1,$2,$3,$4,$5,current_date) returning id`, [person.userId, person.applicationId, `CBTS/26/KUM/${1000 + counter}`, programme.id, campus.id]);
  await database.db.query("insert into public.user_role_assignments(user_id,role_code) values($1,'student')", [person.userId]);
  return { ...person, id: student.id, matricule: `CBTS/26/KUM/${1000 + counter}` };
}

async function newClass({ teacher = lecturer, students = [] } = {}) {
  const [course] = await database.as(registrar.userId, "insert into public.courses(code,title,credits) values($1,'Old Testament',3) returning id", [`OT${(counter += 1)}`]);
  const id = await value(registrar, "admin_create_class", course.id, year.id, programme.id, campus.id, "1", 1);
  await call(registrar, "admin_set_class_lecturers", id, [teacher.userId]);
  for (const student of students) await call(registrar, "admin_set_class_student", id, student.matricule, true);
  return id;
}

/** One exam that counts for everything, with a score for each student. */
async function markClass(classId, scores, by = lecturer) {
  const exam = await value(by, "save_assessment", classId, null, "Exam", 100, 20);
  await call(by, "save_scores", exam, scores);
  return exam;
}

test("a class goes from an empty list to published results that the student can read", async () => {
  const student = await newStudent();
  const classId = await newClass({ students: [student] });
  await markClass(classId, { [student.id]: 15 });
  assert.deepEqual(await call(student, "student_results", student.id), [], "marks are private until they are published");
  assert.deepEqual(await database.as(student.userId, "select * from public.grades"), []);
  await assert.rejects(call(registrar, "admin_publish_results", classId), /not submitted/);
  await call(lecturer, "submit_results", classId);
  await assert.rejects(markClass(classId, { [student.id]: 20 }), /with the registrar/);
  await assert.rejects(call(lecturer, "admin_publish_results", classId), /Staff access/);
  await call(registrar, "admin_publish_results", classId);
  const [result] = await call(student, "student_results", student.id);
  assert.equal(Number(result.mark), 75);
  assert.equal(result.letter, null, "no letters until the seminary adds its scale");
  assert.equal((await database.rows("select 1 from public.email_outbox where recipient=$1 and template_key='results_published'", [student.email])).length, 1);
});

test("returned results are hidden from students until they are published again", async () => {
  const student = await newStudent();
  const classId = await newClass({ students: [student] });
  await markClass(classId, { [student.id]: 10 });
  await call(lecturer, "submit_results", classId);
  await call(registrar, "admin_publish_results", classId);
  await assert.rejects(call(registrar, "admin_return_results", classId, " "), /what must change/);
  await call(registrar, "admin_return_results", classId, "One score is wrong.");
  assert.deepEqual(await call(student, "student_results", student.id), []);
  const seen = async (person) => (await call(person, "list_classes")).find((item) => item.id === classId);
  assert.equal((await seen(lecturer)).results_note, "One score is wrong.");
  assert.equal((await seen(student)).results_note, null, "the note is not for the student");
});

test("the seminary's own scale gives letters and points", async () => {
  const student = await newStudent();
  const classId = await newClass({ students: [student] });
  await markClass(classId, { [student.id]: 12 });
  await call(lecturer, "submit_results", classId);
  await database.as(registrar.userId, "insert into public.grade_bands(letter,minimum,points,passed) values('P',50,2,true),('F',0,0,false),('D',80,4,true)");
  await call(registrar, "admin_publish_results", classId);
  await database.as(registrar.userId, "delete from public.grade_bands");
  const [result] = await call(student, "student_results", student.id);
  assert.deepEqual([result.letter, result.passed], ["P", true], "a later change of the scale keeps old results");
});

test("incomplete or impossible marks are refused", async () => {
  const [one, two] = [await newStudent(), await newStudent()];
  const classId = await newClass({ students: [one, two] });
  const exam = await value(lecturer, "save_assessment", classId, null, "Exam", 70, 20);
  await assert.rejects(call(lecturer, "save_scores", exam, { [one.id]: 21 }), /between 0 and 20/);
  await assert.rejects(call(lecturer, "save_scores", exam, { [(await newStudent()).id]: 5 }), /class list/);
  await assert.rejects(call(lecturer, "save_assessment", classId, null, "Test", 40, 10), /pass 100/);
  await call(lecturer, "save_scores", exam, { [one.id]: 18 });
  await assert.rejects(call(lecturer, "submit_results", classId), /add up to 100/);
  const quiz = await value(lecturer, "save_assessment", classId, null, "Test", 30, 10);
  await assert.rejects(call(lecturer, "submit_results", classId), /3 scores are missing/);
  await assert.rejects(call(lecturer, "delete_assessment", exam), /Clear the scores/);
  await assert.rejects(call(lecturer, "save_assessment", classId, exam, "Exam", 70, 10), /higher score/);
  await call(lecturer, "save_scores", exam, { [two.id]: 0 });
  await call(lecturer, "save_scores", quiz, { [one.id]: 5, [two.id]: 10 });
  const roster = await call(lecturer, "class_roster", classId);
  assert.deepEqual(roster.map((row) => Number(row.mark)).sort((a, b) => a - b), [30, 78]);
  await call(lecturer, "save_scores", quiz, { [one.id]: null });
  await assert.rejects(call(lecturer, "submit_results", classId), /1 scores are missing/);
});

test("people reach only their own classes", async () => {
  const [student, stranger] = [await newStudent(), await newStudent()];
  const classId = await newClass({ students: [student] });
  await assert.rejects(call(otherLecturer, "class_roster", classId), /not available/);
  await assert.rejects(call(otherLecturer, "save_assessment", classId, null, "Exam", 100, 20), /not available/);
  await assert.rejects(call(student, "class_roster", classId), /not available/);
  await assert.rejects(call(student, "save_assessment", classId, null, "Exam", 100, 20), /not available/);
  await assert.rejects(call(stranger, "student_results", student.id), /not available/);
  await assert.rejects(call(stranger, "student_attendance", student.id), /not available/);
  assert.deepEqual(await call(stranger, "student_profile", student.id), []);
  assert.equal((await call(student, "student_profile"))[0].matricule, student.matricule);
  assert.ok(!(await call(stranger, "list_classes")).some((item) => item.id === classId));
  for (const table of ["grades", "class_enrolments", "attendance_records", "course_offerings"]) {
    await assert.rejects(database.as(lecturer.userId, `delete from public.${table}`), /permission denied/);
  }
});

test("attendance names every student and follows the timetable", async () => {
  const [one, two] = [await newStudent(), await newStudent()];
  const classId = await newClass({ students: [one, two] });
  const save = (records, { lesson = null, at = new Date(Date.now() - 3600_000), by = lecturer, session = null } = {}) =>
    value(by, "save_attendance", classId, session, lesson, at, "Genesis 1", records);
  await assert.rejects(save({ [one.id]: "present" }), /every student/);
  await assert.rejects(save({ [one.id]: "present", [two.id]: "maybe" }), /every student/);
  await assert.rejects(save({ [one.id]: "present", [two.id]: "late" }, { at: new Date(Date.now() + 86_400_000) }), /opens when/);
  const session = await save({ [one.id]: "present", [two.id]: "absent" });
  await save({ [one.id]: "present", [two.id]: "late" }, { session });
  await assert.rejects(save({ [one.id]: "present", [two.id]: "late" }, { by: otherLecturer }), /not available/);
  const [row] = await call(two, "student_attendance", two.id);
  assert.deepEqual([Number(row.late), Number(row.absent)], [1, 0]);

  const start = new Date(Date.now() - 7200_000);
  await call(registrar, "admin_add_lessons", classId, start, new Date(start.getTime() + 3600_000), "Room attendance");
  const [lesson] = await call(lecturer, "list_timetable", new Date(start.getTime() - 1000), new Date(), classId);
  const first = await save({ [one.id]: "present", [two.id]: "present" }, { lesson: lesson.id });
  assert.equal(await save({ [one.id]: "absent", [two.id]: "present" }, { lesson: lesson.id }), first, "one register for one lesson");
});

test("the timetable refuses a clash of room, lecturer or students", async () => {
  const student = await newStudent();
  const classId = await newClass({ students: [student] });
  const at = (hour) => `2027-03-01 ${hour}:00+01`;
  const add = (id, from, to, room, until = null) => value(registrar, "admin_add_lessons", id, at(from), at(to), room, until);
  assert.equal(await add(classId, "08", "10", "Hall A", "2027-03-29"), 5);
  await assert.rejects(add(await newClass({ teacher: otherLecturer }), "09", "11", " hall a "), /the room/);
  await assert.rejects(add(await newClass(), "09", "11", "Hall B"), /the lecturer/);
  const shared = await newClass({ teacher: otherLecturer, students: [student] });
  await assert.rejects(add(shared, "09", "11", "Hall C"), /the students/);
  assert.equal(await add(shared, "10", "12", "Hall A"), 1, "lessons may follow each other");
  const lessons = await call(student, "list_timetable", "2027-03-01", "2027-04-01");
  assert.equal(lessons.length, 6);
  assert.equal(await value(registrar, "admin_delete_lesson", lessons[2].id, true), 4);
  await assert.rejects(call(lecturer, "admin_add_lessons", classId, at("14"), at("15"), "Hall A"), /Staff access/);
});

test("filling a class adds the right group once, and a used class cannot be deleted", async () => {
  const student = await newStudent();
  const classId = await newClass();
  assert.ok(await value(registrar, "admin_fill_class", classId) >= 1);
  assert.equal(await value(registrar, "admin_fill_class", classId), 0);
  await call(registrar, "admin_set_class_student", classId, student.matricule, false);
  assert.ok(!(await call(lecturer, "class_roster", classId)).some((row) => row.matricule === student.matricule));
  assert.equal(await value(registrar, "admin_fill_class", classId), 0, "a removed student stays out");
  const unused = await newClass();
  await call(registrar, "admin_delete_class", unused);
  const used = await newClass({ students: [student] });
  await markClass(used, { [student.id]: 1 });
  await assert.rejects(call(registrar, "admin_delete_class", used), /cannot be deleted/);
});

test("school fees are charged once and can be paid in parts", async () => {
  const student = await newStudent();
  const [fee] = await database.as(finance.userId, `insert into public.school_fees(academic_year_id,programme_id,label,amount_minor,due_on)
    values($1,$2,'Tuition',150000,'2027-01-31') returning id`, [year.id, programme.id]);
  assert.ok(await value(finance, "admin_charge_school_fee", fee.id) >= 1);
  assert.equal(await value(finance, "admin_charge_school_fee", fee.id), 0);
  const invoice = (await database.as(student.userId, "select * from public.invoices"))[0];
  const status = async () => (await database.one("select status from public.invoices where id=$1", [invoice.id])).status;
  const pay = (amount, reference, method = "bursary") => call(finance, "admin_record_school_payment", invoice.id, amount, method, reference);

  await pay(50000, "S-1");
  assert.equal(await status(), "partially_paid");
  await assert.rejects(pay(50000, "s-1"), /already recorded/);
  await assert.rejects(pay(100001, "S-2"), /between 100 and 100000/);
  await assert.rejects(call(student, "admin_record_school_payment", invoice.id, 100, "bursary", "S-3"), /Staff access/);

  const online = await database.one("select * from app_private.begin_school_payment($1,60000,'test')", [invoice.id]);
  const settle = (payment, amount) => database.one("select app_private.settle_payment($1,true,$2,'XAF',$3) as result", [payment.id, amount, crypto.randomUUID()]);
  assert.equal((await settle(online, 60000)).result, "paid");
  await pay(40000, "Church grant", "scholarship");
  assert.equal(await status(), "paid");
  assert.equal(Number((await call(student, "student_profile"))[0].balance), 0);
  await assert.rejects(pay(100, "S-4"), /already paid/);
  await assert.rejects(call(finance, "admin_void_charge", invoice.id, "Mistake"), /already has a payment/);
});

test("late online money after a bursary payment is kept as credit", async () => {
  const student = await newStudent();
  const [fee] = await database.as(finance.userId, "insert into public.school_fees(academic_year_id,programme_id,label,amount_minor) values($1,$2,'Library',5000) returning id", [year.id, programme.id]);
  await value(finance, "admin_charge_school_fee", fee.id);
  const invoice = await database.one("select * from public.invoices where student_user_id=$1 and school_fee_id=$2", [student.userId, fee.id]);
  const online = await database.one("select * from app_private.begin_school_payment($1,5000,'test')", [invoice.id]);
  await call(finance, "admin_record_school_payment", invoice.id, 5000, "bursary", "L-1");
  await database.one("select app_private.settle_payment($1,true,5000,'XAF','late-1')", [online.id]);
  assert.equal(await value(finance, "admin_list_students", student.matricule).then(() => database.one("select app_private.student_balance($1)::int as b", [student.userId])).then((row) => row.b), -5000);
  assert.ok(await database.one("select 1 from public.audit_events where action='payment.overpaid' and entity_id=$1", [online.id]));
});

test("a cancelled charge is not made again", async () => {
  const student = await newStudent();
  const [fee] = await database.as(finance.userId, "insert into public.school_fees(academic_year_id,programme_id,label,amount_minor) values($1,$2,'Hostel',9000) returning id", [year.id, programme.id]);
  await value(finance, "admin_charge_school_fee", fee.id);
  const invoice = await database.one("select id from public.invoices where student_user_id=$1 and school_fee_id=$2", [student.userId, fee.id]);
  await assert.rejects(call(finance, "admin_void_charge", invoice.id, ""), /reason/);
  await call(finance, "admin_void_charge", invoice.id, "Lives at home");
  assert.equal(await value(finance, "admin_charge_school_fee", fee.id), 0);
});

test("staff find students, change their year, and explain a new status", async () => {
  const student = await newStudent();
  const [row] = await call(finance, "admin_list_students", student.matricule);
  assert.equal(row.id, student.id);
  await assert.rejects(call(lecturer, "admin_list_students", ""), /Staff access/);
  await call(registrar, "admin_update_student", student.id, 2, "active", null);
  await assert.rejects(call(registrar, "admin_update_student", student.id, 2, "withdrawn", ""), /reason/);
  await call(registrar, "admin_update_student", student.id, 2, "graduated", "Finished all courses");
  await assert.rejects(call(finance, "admin_update_student", student.id, 3, "active", "x"), /Staff access/);
  assert.equal((await call(student, "student_profile"))[0].status, "graduated");
});

test("a former lecturer loses access to the classes", async () => {
  const teacher = await database.makeStaff("leaving@example.test", "lecturer");
  const classId = await newClass({ teacher });
  assert.deepEqual(await call(teacher, "class_roster", classId), []);
  await call(admin, "admin_set_staff_role", teacher.email, "lecturer", false);
  await assert.rejects(call(teacher, "class_roster", classId), /not available/);
  await assert.rejects(call(registrar, "admin_set_class_lecturers", classId, [teacher.userId]), /lecturer role/);
});

test("a notice reaches only its audience", async () => {
  const student = await newStudent();
  await database.as(registrar.userId, `insert into public.announcements(title,body,status,published_at,audience)
    values('For all','x','published',now(),'everyone'),('Staff meeting','x','published',now(),'lecturers'),('Later','x','draft',null,'everyone')`);
  const titles = async (person) => (await database.as(person.userId, "select title from public.announcements order by title")).map((row) => row.title);
  assert.deepEqual(await titles(student), ["For all"]);
  assert.deepEqual(await titles(lecturer), ["For all", "Staff meeting"]);
});

test("a payment entered by mistake can be cancelled and entered again", async () => {
  const student = await newStudent();
  const [fee] = await database.as(finance.userId, "insert into public.school_fees(academic_year_id,programme_id,label,amount_minor) values($1,$2,'Books',150000) returning id", [year.id, programme.id]);
  await value(finance, "admin_charge_school_fee", fee.id);
  const invoice = await database.one("select id from public.invoices where student_user_id=$1 and school_fee_id=$2", [student.userId, fee.id]);
  await call(finance, "admin_record_school_payment", invoice.id, 150000, "bursary", "B-9");
  const wrong = await database.one("select id from public.payments where invoice_id=$1", [invoice.id]);
  await assert.rejects(call(student, "admin_cancel_school_payment", wrong.id, "x"), /Staff access/);
  await call(finance, "admin_cancel_school_payment", wrong.id, "It was 50,000");
  await call(finance, "admin_record_school_payment", invoice.id, 50000, "bursary", "B-9");
  assert.equal((await database.one("select status from public.invoices where id=$1", [invoice.id])).status, "partially_paid");
  await assert.rejects(database.as(finance.userId, "update public.school_fees set amount_minor=1000 where id=$1", [fee.id]), /already charged/);
});

test("people cannot mark themselves, and changed marks leave a trace", async () => {
  const student = await newStudent();
  await call(admin, "admin_set_staff_role", student.email, "lecturer", true);
  const classId = await newClass({ teacher: student, students: [student] });
  await assert.rejects(call(student, "save_assessment", classId, null, "Exam", 100, 20), /that you attend/);
  const exam = await markClass(classId, { [student.id]: 12 }, registrar);
  await call(registrar, "save_scores", exam, { [student.id]: 20 });
  const change = await database.one("select * from public.audit_events where action='mark.update' order by created_at desc limit 1");
  assert.deepEqual([Number(change.metadata.before.score), Number(change.metadata.after.score), change.actor_user_id], [12, 20, registrar.userId]);
});

test("clashes are also found when people join a class later", async () => {
  const student = await newStudent();
  const lesson = ["2027-05-03 08:00+01", "2027-05-03 10:00+01"];
  const first = await newClass({ students: [student] });
  await call(registrar, "admin_add_lessons", first, ...lesson, "Room X");
  const second = await newClass({ teacher: otherLecturer });
  await call(registrar, "admin_add_lessons", second, ...lesson, "Room Y");
  await assert.rejects(call(registrar, "admin_set_class_student", second, student.matricule, true), /would clash/);
  await assert.rejects(call(registrar, "admin_set_class_lecturers", second, [lecturer.userId]), /would clash/);
});

test("a student who leaves does not hold up the results, and never sees the registrar's note", async () => {
  const [stays, leaves] = [await newStudent(), await newStudent()];
  const classId = await newClass({ students: [stays, leaves] });
  await markClass(classId, { [stays.id]: 10 });
  await call(registrar, "admin_update_student", leaves.id, 1, "withdrawn", "Moved away");
  await call(lecturer, "submit_results", classId);
  await assert.rejects(database.as(stays.userId, "select results_note from public.course_offerings"), /permission denied/);
});
