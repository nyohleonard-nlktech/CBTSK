import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createDatabase } from "./support/database.mjs";

let database;
let registrar;
let finance;
let admin;
let programme;
let campus;
let counter = 0;

const call = (person, name, ...values) =>
  database.as(person.userId, `select * from public.${name}(${values.map((_, index) => `$${index + 1}`).join(",")})`, values);
const value = async (person, name, ...values) => Object.values((await call(person, name, ...values))[0])[0];

/** Creates only the sign-in account, as Neon Auth does. Nothing is opened yet. */
async function newAccount(email, verified = true) {
  const { id } = await database.one(`insert into neon_auth."user"(name,email,"emailVerified") values('Other Name',$1,$2) returning id`, [email, verified]);
  return { userId: id, email };
}

async function addStudent({ email = `old${(counter += 1)}@example.test`, matricule = `OLD/${1000 + (counter += 1)}`, year = 2, by = registrar } = {}) {
  const id = await value(by, "admin_add_student", "Paul", "Nkeng", email, "677000000", matricule, programme.id, campus.id, year, "2025-09-01");
  return { id, email, matricule };
}

before(async () => {
  database = await createDatabase();
  registrar = await database.makeStaff("registrar@example.test", "registrar");
  finance = await database.makeStaff("finance@example.test", "finance");
  admin = await database.makeStaff("admin@example.test", "admin");
  await database.db.query("update public.admission_cycles set status='open'");
  programme = await database.one("select id from public.programmes where code='DIP-TH'");
  campus = await database.one("select id from public.campuses where code='KUM'");
});
after(() => database.close());

test("a student from before the website is added, charged, and later claims the account by email", async () => {
  const student = await addStudent({ email: "Paul@Example.test" });
  const [year] = await database.as(registrar.userId, "insert into public.academic_years(code,label,status) values('2026-2027','2026/2027','active') returning id");
  const [fee] = await database.as(finance.userId,
    "insert into public.school_fees(academic_year_id,programme_id,label,amount_minor) values($1,$2,'Tuition',50000) returning id", [year.id, programme.id]);
  assert.equal(await value(finance, "admin_charge_school_fee", fee.id), 1, "fees work before the student signs in");

  const person = await newAccount("paul@example.test");
  assert.equal(await value(person, "claim_student_record"), true);
  assert.equal(await value(person, "claim_student_record"), false, "a second sign-in changes nothing");
  const [profile] = await call(person, "student_profile", null);
  assert.equal(profile.id, student.id);
  assert.equal(profile.display_name, "Paul Nkeng", "the office's spelling of the name is kept");
  assert.equal(Number(profile.balance), 50000);
  assert.deepEqual((await database.as(person.userId, "select role_code from public.user_role_assignments")).map((row) => row.role_code), ["student"]);
  assert.equal((await database.rows("select 1 from public.user_profiles where user_id like 'pending:%'")).length, 0);
});

test("only the confirmed owner of the address can claim a record", async () => {
  const student = await addStudent();
  const stranger = await newAccount("stranger@example.test");
  assert.equal(await value(stranger, "claim_student_record"), false);
  assert.deepEqual(await call(stranger, "student_profile", student.id), []);
  const unconfirmed = await newAccount(student.email, false);
  assert.equal(await value(unconfirmed, "claim_student_record"), false);
  assert.deepEqual(await call(unconfirmed, "student_profile", student.id), []);
});

test("someone who already has an account is linked at once, and the unused draft goes away", async () => {
  const person = await database.signUp("has-account@example.test");
  await addStudent({ email: person.email });
  assert.equal((await call(person, "student_profile", null)).length, 1);
  assert.deepEqual(await database.rows("select 1 from public.applications where applicant_user_id=$1", [person.userId]), []);
});

test("a real application is never bypassed or deleted", async () => {
  const person = await database.signUp("applied@example.test");
  await database.db.query("update public.applications set status='submitted' where id=$1", [person.applicationId]);
  await assert.rejects(addStudent({ email: person.email }), /has an application/);
});

test("adding refuses other roles, repeats and wrong details", async () => {
  const student = await addStudent();
  await assert.rejects(addStudent({ by: finance }), /Staff access/);
  await assert.rejects(addStudent({ email: student.email.toUpperCase() }), /already a student/);
  await assert.rejects(addStudent({ matricule: student.matricule }), /belongs to another student/);
  await assert.rejects(addStudent({ email: "not an address" }), /valid email/);
  await assert.rejects(addStudent({ year: 9 }), /year of study/);
});

test("a wrong address can be corrected until the account is claimed", async () => {
  const student = await addStudent();
  const person = await newAccount("right@example.test");
  await call(registrar, "admin_change_student_email", student.id, "right@example.test");
  assert.equal((await call(person, "student_profile", null))[0].id, student.id, "an existing account is linked at once");
  await assert.rejects(call(registrar, "admin_change_student_email", student.id, "other@example.test"), /already uses/);
});

test("a matricule without an application can be corrected, and the old number stays reserved", async () => {
  const student = await addStudent();
  await call(registrar, "admin_correct_student_matricule", student.id, "FIXED/0001", "Typing mistake");
  await assert.rejects(addStudent({ matricule: student.matricule }), /belongs to another student/);
  await assert.rejects(call(finance, "admin_correct_student_matricule", student.id, "FIXED/0002", "No"), /Staff access/);
});

test("a year group moves up once, without the students who were left out", async () => {
  const moving = await addStudent({ year: 3 });
  const staying = await addStudent({ year: 3 });
  assert.equal(await value(registrar, "admin_move_students_up", [moving.id], 3), 1);
  assert.equal(await value(registrar, "admin_move_students_up", [moving.id], 3), 0, "pressing the button twice does not skip a year");
  const years = await database.rows("select id,study_year from public.students where id=any($1)", [[moving.id, staying.id]]);
  assert.equal(years.find(({ id }) => id === moving.id).study_year, 4);
  assert.equal(years.find(({ id }) => id === staying.id).study_year, 3);
  await assert.rejects(call(finance, "admin_move_students_up", [staying.id], 3), /Staff access/);
});

test("new staff do not leave an empty application behind, but a started one is kept", async () => {
  const lecturer = await database.signUp("new-lecturer@example.test");
  await call(admin, "admin_set_staff_role", lecturer.email, "lecturer", true);
  assert.deepEqual(await database.rows("select 1 from public.applications where id=$1", [lecturer.applicationId]), []);
  const started = await database.signUp("started@example.test");
  await database.as(started.userId, "insert into public.application_step_progress(application_id,step_key,status,data) values($1,'finance','in_progress','{}')", [started.applicationId]);
  await call(admin, "admin_set_staff_role", started.email, "lecturer", true);
  assert.equal((await database.rows("select 1 from public.applications where id=$1", [started.applicationId])).length, 1);
});

test("the helpers behind these actions cannot be called from the browser", async () => {
  await assert.rejects(database.as(registrar.userId, "select app_private.drop_empty_draft($1)", [registrar.userId]), /permission denied/);
  await assert.rejects(database.as(registrar.userId, "select app_private.link_student('pending:x',$1)", [registrar.userId]), /permission denied/);
});
