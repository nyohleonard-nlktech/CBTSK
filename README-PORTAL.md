# The portal: admissions and student management

## How an application moves

```
In progress ──submit──> Submitted ──> Under review ──> Admitted ──> Enrolled as student
                            │              │      ├──> Waiting list
Needs changes <─────────────┴── returned ──┘      └──> Not admitted
     └──submit again──> Submitted
```

1. Staff open an **intake**. People can apply only while one is open.
2. The applicant creates an account, confirms the email with a 6-digit code and fills in 12 sections. Drafts save while they type.
3. The database checks each finished section again (`complete_application_step`).
4. `application_blockers` lists what is still missing. The applicant sees that list, and `submit_application` refuses until it is empty, so the screen and the rule cannot disagree.
5. Staff review documents and recommendations, record the exam, decide, and enrol. The allowed moves are in `allowed_status_changes`.

The admission rules are in one file, in reading order: `database/migrations/0002_admissions_portal.sql`.

## After enrolment

1. Staff add the **academic year** and **courses** under Academics, then **classes** under Classes: one course, for one group, in one semester.
2. They choose the lecturers, add the students of the group with one button, and plan lessons. A clash of room, lecturer or students is refused.
3. The **lecturer** takes attendance and enters marks. The weights of the tests make 100 percent.
4. Results move: with the lecturer ──submit──> with the registrar ──publish──> visible to students. The registrar can return them with a note. Marks are locked while they are submitted or published, and every changed mark is kept in the record.
5. **School fees** are added per programme and year, then charged to the students with one button. Students pay in parts, online or at the bursary. A wrong bursary entry can be cancelled with a reason.

**Students who joined before the website:** the Registrar adds them under Students, "Add an existing student", with the matricule they already have. Classes, marks and fees work at once. The student creates an account with the same email address, and the record is then theirs.

**School calendars:** a calendar is a rhythm of the school, such as Regular (August to May) or Summer (June to September). Staff add as many as they need under Academics and name them freely. Each calendar has its own academic years, and one of them can be current. Every student follows one calendar, which decides the classes, semesters and fees they get. Applicants choose one when more than one is open to them.

**Course registration:** under Academics, each semester has registration dates and the least and most credits a student may take. Students choose under Register. The system refuses too many or too few credits, two courses at the same time, and the same course twice. The office approves or returns each list under Registration; a semester can also approve by itself. While registration is open, students can send changes, which is how adding and dropping works.

**Letters and transcripts:** an administrator adds the wording and the people who sign under Settings. The office issues a letter on the application page and a transcript on the student page. Each keeps a fixed copy and a code that anyone can check at `/verify`. Reopening an admission cancels its letter.

**The public website:** staff edit Leadership, Faculty, News, calendar events and the library under Website. Photos are public, so ask the person first.

**A new academic year:** under Students, "Move a year group up" moves one programme and year together. Clear the box of anyone who repeats.

The student uses the same email and password as for the application. After enrolment, signing in opens the student account.

These rules are in `database/migrations/0003_student_management.sql` and `0004_existing_students.sql`. Calendars, registration, letters and website pages are in `0005_calendars_and_registration.sql` and `0006_documents_and_website.sql`.

## How a request travels

```
Page ──> /api/data ──(the person's own token)──> Neon Data API ──> access rules decide which rows
Page ──> /api/documents, /api/payments, /api/referee ──> our server checks, then uses its own keys
```

- **The browser never gets a key.** It has only a session cookie that belongs to this site.
- **The database decides.** Row level security limits what each person reads; important changes go through functions that check the role.
- **A payment counts only after Fapshi itself confirms the exact amount** (`src/lib/server/payments.ts`).
- **A recommendation that has arrived is never deleted**, even if the applicant edits the referees.
- **Emails are queued in the same step as the change that causes them** (`email_outbox`), then sent and retried. Staff see undelivered ones under System.
- **Files are not virus-scanned.** No scanner is connected, so staff see a reminder.

## Who can do what

| Role | Can |
|---|---|
| Applicant | See and fill in their own application |
| Student | See their own timetable, attendance, results and fees, and pay |
| Lecturer | Take attendance and enter marks, only for their own classes |
| Finance | See the lists of applicants and students, and manage every fee |
| Registrar | Review, decide and enrol; plan classes, timetable and exams; publish results |
| Administrator | All of that, plus the pledge, publishing verses and staff access |

## Set it up

Work on the Neon branch **portal-dev** first. `npm run db:migrate` adds whatever is missing there.

1. Run `npm run setup`. It creates `.env.local` and lists what is missing. `.env.example` says where to find each value.
2. Run `npm run db:migrate`. It brings the database up to date and is safe to repeat. Afterwards choose **Refresh schema cache** in Neon Console > Data API, or the website cannot see new tables.
3. Run `npm run dev`, open `/apply/login` and create your own account.
4. Run `npm run make-admin -- you@example.com`, then open `/admin`.
5. Under **Settings**: add the approved pledge, check every fee and document, hide any campus you do not use, and open the intake. **Nobody can submit until the pledge is there.**

`/api/status` and the **System** page show which services are switched on.

## Go live

1. Choose the live Neon branch. Turn on Auth, the Data API (public schema), Storage with a private bucket, and email confirmation by code.
2. Under Neon Auth, add the live address as a trusted domain and connect your own email sender. The shared one is for testing.
3. In Vercel, add every setting for that branch, then deploy.
4. With the live `DATABASE_URL` in `.env.local`, run `npm run db:migrate`, then refresh the schema cache.
5. In Fapshi, set the webhook to `https://<your-site>/api/payments/webhook`. Keys that start with `FAK_TEST_` use Fapshi’s test service.

## Tests

`npm test` runs the real database files on an in-memory PostgreSQL. It checks the workflow, the access rules and the site, and needs no account.

## Before opening to applicants

- [ ] Pledge wording approved and added
- [ ] Admission letter wording approved, and the people who sign added
- [ ] Credit limits and registration dates set for each semester
- [ ] Programmes, campuses, fees, documents and referees confirmed
- [ ] Exam rule chosen: before or after submission
- [ ] Privacy notice approved, including how long records are kept
- [ ] Codes and emails arrive in Gmail and Yahoo, not in spam
- [ ] A real payment, a failed payment and a refund tested with Fapshi
- [ ] Protected computers for staff who open files, or a virus scanner
- [ ] Database backups turned on and one restore tested

## Decisions for the seminary

The system works without these answers. This is what it does until then.

| Question | Until it is answered |
|---|---|
| What are the grade letters, points and pass mark? | Marks out of 100, without letters. Add the scale under Academics. |
| Who approves results? | The lecturer submits; any registrar or administrator publishes. |
| Do poor attendance or unpaid fees block exams or results? | Nothing is blocked. Both are shown. |
| When a course is repeated, which mark counts? | Both count in the average. |
| Are fees the same on every campus? | Fees depend on programme and year, not on campus. |
| What happens with overpayments and refunds? | Extra money counts as credit. Refunds are made outside the system. |
| When do students move up a year? | The registrar decides, and moves a whole group with one button. |

## Not built yet

Borrowing and returning library books, students paying a fee for a transcript, and importing many existing students from a spreadsheet.
