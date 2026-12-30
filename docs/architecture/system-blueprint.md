# CBTSK integrated digital campus — system blueprint

- Status: Implementation baseline; institutional policy values remain subject to registrar approval
- Date: 2026-12-30
- Institution: Cameroon Baptist Theological Seminary (single institution)
- Initial rollout: one seminary deployment; no multi-tenant or campus-as-tenant design

## 1. Product outcome

Deliver one connected institutional platform with a public website, admissions, registrar operations, student records, academics, finance, and communication. Public information is readable without an account. Applicants and staff use authenticated, role-appropriate workspaces. An admitted applicant becomes a student without losing the original application, decision, or payment history.

There are currently no live applicant or student accounts and no production application records to migrate. The new system should therefore start with a clean database. Existing Supabase code is a reference for requirements and historical implementation only; it is not a source of production data.

## 2. Product areas

### 2.1 Public institutional website
- Home, history, mission/faith/philosophy, leadership, faculty, departments, programmes, campus information, news, events, contact, admissions information and privacy notice.
- Responsive, accessible navigation and search-engine metadata.
- Content is published by authorized staff; unpublished drafts are never public.
- Programme, fee, deadline and policy facts must come from approved institutional records, not hard-coded assumptions.

### 2.2 Admissions portal
- Applicant registration, email verification, sign-in, password recovery and secure session management.
- Application draft creation, save/resume, progress indicators and submission receipt.
- Personal information, education history, programme selection, ministry interest, marital/family fields only where approved, faith/experience and pledge, referees, document uploads, exam information and payment.
- Dynamic document and referee requirements are configured per programme/admission cycle by authorized staff.
- Private documents with signed, short-lived access; upload type/size validation and malware scanning before staff review.
- Applicant can view their own status, outstanding requirements, communications, receipts and decision letter.
- Applicants may have more than one application over time. The database must not impose a lifetime one-application-per-account restriction.

### 2.3 Registrar and admissions administration
- Staff dashboard, queue, search, filters, application detail, document/reference review, internal notes and audited status changes.
- Configurable admission cycles, programmes, campuses, document requirements, fees and deadlines.
- Exam scheduling and result entry.
- Decision workflow: under review, admitted, waitlisted or rejected, with reason, decision actor and timestamp.
- Admission validation is a distinct institution-controlled step. The exact sequence and authorized decision roles must be confirmed by CBTS before implementation; do not infer that exam completion alone constitutes admission.
- Generate and issue admission letters only after the required approval state.
- Convert an admitted applicant to a student through an explicit, idempotent operation; preserve the application and all its history.

### 2.4 Student information system
- Student profile and institutional matricule.
- Programme, department, cohort and academic-year enrolment.
- Course catalogue, lecturer assignments, class lists, timetable and attendance.
- Assessment components, grades, result approval/publication and transcript generation.
- Student status history (active, deferred, withdrawn, completed, graduated) with reasons and audit history.
- Student self-service for profile, timetable, attendance, results, notices and downloadable approved documents.

### 2.5 Finance and communication
- Configurable application, registration and academic fees; do not ship sample fees as real prices.
- Payment initiation, provider callback/webhook verification, idempotent reconciliation, receipts and staff reconciliation.
- Fapshi is the preferred candidate for a provider proof-of-concept; it is not approved or configured yet. No real payment flow until merchant onboarding, current API details, fees, callback security and refund/reconciliation rules are approved.
- Email first for verification, application events and decisions. SMS is a later phase after admissions is in active use and sender/provider approval is obtained.
- Outbox/retry model for messages; delivery failures visible to authorized staff.

## 3. Roles and authorization

Initial roles:
- Applicant: manage only their own profile and applications; read only their own status, messages, receipts and permitted documents.
- Student: access only their own student services and records.
- Lecturer: access assigned courses and authorized class/assessment information only.
- Registrar: process applications, records, enrolments, academic administration and approved reports.
- Finance: view/reconcile finance records and fees within assigned scope; cannot change academic decisions.
- Admin: manage staff access, system configuration and institution-wide settings.
- Public: read published public content only.

Authorization must be enforced server-side for every read and write, not merely by hiding UI. Staff role assignment must require a trusted bootstrap/admin operation; users must never grant themselves staff privileges. Sensitive actions must write immutable audit events.

## 4. Proposed technical architecture

- Web application: retain Next.js App Router, React and TypeScript after runtime compatibility validation.
- Hosting/runtime: Cloudflare Workers with the currently supported OpenNext path, only after a working deployment proof-of-concept.
- Database: Neon PostgreSQL as the target relational database. Use migrations checked into Git; use a Cloudflare-supported connection strategy (Hyperdrive or the supported Neon serverless driver) selected by load/runtime tests.
- Authentication: select and prove a server-side auth library compatible with Next.js on Cloudflare Workers and Neon before writing the production auth migration. Do not port Supabase Auth by changing connection strings.
- File storage: private Cloudflare R2 bucket; all access through authorized server endpoints and short-lived signed URLs. Add malware scanning/quarantine before any file is treated as clean.
- Payments: Fapshi proof-of-concept after admissions rules and merchant details are approved.
- Email: provider-neutral adapter; choose a sender/provider and domain after institutional approval.
- Observability: structured logs with sensitive fields redacted, error monitoring, health checks, backup/restore tests and audit logs.
- Delivery: GitHub Actions CI; deployment credentials only in GitHub/Cloudflare secrets, never committed or pasted into source.

No production secrets, database, Cloudflare resources, payment settings or email sender are configured by this blueprint.

## 5. Core domain model

The schema should separate identity, admissions, student lifecycle and academic operations.

- Identity: users, sessions, roles, user_role_assignments.
- Institution: campuses, departments, programmes, admission_cycles, academic_years.
- Admissions: applications, application_step_progress, education_records, referees, referee_invitations, referee_responses, document_requirements, documents, entrance_exams, exam_sessions, exam_results, application_reviews, admission_decisions, admission_letters.
- Finance: fee_schedules, fee_items, invoices, payments, payment_events, receipts, refunds, reconciliation_records.
- Student records: students, student_status_history, enrolments, matricule_sequences, matricule_history.
- Academics: courses, course_offerings, lecturer_assignments, class_enrolments, timetable_events, attendance_sessions, attendance_records, assessment_components, grades, result_publications, transcripts.
- Operations: announcements, notifications, email_outbox, audit_events, system_settings.

Use UUID primary keys, explicit foreign keys, check constraints, unique constraints and indexes. Use append-only history for decisions, payments, status changes and matricule changes. Store sensitive data in typed columns or normalized tables, not an unvalidated JSON blob. Use database transactions for multi-record state transitions.

## 6. Non-negotiable integrity rules

1. An applicant can own multiple applications across cycles; enforce uniqueness only where the actual business rule requires it.
2. A submitted application's fee amount and currency are derived from the active fee schedule and programme/cycle at payment creation. Changing programme invalidates or recalculates an unpaid quote; never mark an underpayment as paid.
3. Payment callbacks are authenticated and idempotent. Store provider events with unique provider event/reference identifiers and reconcile payment, invoice/application state and audit record atomically.
4. A checkout session cannot be created without a durable pending payment record. Expired/failed checkouts are terminal or explicitly retryable; stale checkout links are not reused.
5. A referee response is preserved once received. Editing referee contact details must not silently delete or reset an already received recommendation.
6. Applicants cannot nominate their own email as a referee. Referee invitation tokens are hashed, expiring, single-use and rate-limited.
7. Document requirements are explicit per programme and cycle. Missing requirements cannot silently become optional because a seed table is empty.
8. A document is not reviewable as clean until a real scanner has approved it. No permanent CLEAN state may be assigned by a placeholder.
9. Application submission must validate every required section and document on the server in one transaction.
10. Entrance-exam timing and medical clearance requirements must follow written CBTS policy; do not hard-code an assumed sequence.
11. Matricules are issued at the institution-approved lifecycle point, not automatically to bots or every draft signup. The registrar must approve the issuance rule.
12. Student conversion is idempotent and preserves the application, admission decision, payments and audit trail.
13. All privileged state changes are attributable to a staff actor and include a reason where appropriate.
14. Applicant/student access is restricted to their own records; lecturers and finance staff receive least-privilege access.

## 7. Delivery phases and acceptance gates

### M0 — engineering safety (in progress)
- CI, test harness, type-check and build checks.
- Repair dead navigation and document hosting/runtime direction.
- Keep this work isolated in a reviewable PR.

### M1 — public website
- Finish the institutional public information architecture and responsive pages.
- Establish a typed content source for programmes, staff, departments, news and events.
- Add staff-managed publishing only after authentication and authorization exist.
- Acceptance: every public navigation link resolves; no invented programme, fee, staff or policy details; accessibility and mobile checks pass.

### M2 — platform foundation
- Prove Next.js/OpenNext/Workers deployment and Neon connectivity in a non-production environment.
- Select and test authentication; create schema/migrations, RBAC, audit trail, R2 private storage, email adapter and backup/restore procedure.
- Acceptance: automated tests prove anonymous access is blocked, cross-user access is blocked, staff roles cannot be self-assigned, private files cannot be read without authorization, and migrations can be applied/reverted or safely rolled forward.

### M3 — admissions
- Implement applicant journey, server-side validation, configurable requirements, referees, document quarantine/review, exam workflow and registrar review.
- Acceptance: end-to-end tests cover save/resume, multiple applications, invalid submissions, document scanning, referee token abuse, status transitions and audit history.

### M4 — decisions, finance and student conversion
- Implement institution-approved decision/validation workflow, letters, fee schedule, payment proof-of-concept, webhook reconciliation and student conversion.
- Acceptance: replayed/duplicate callbacks cannot double-credit; underpayments cannot satisfy invoices; conversion is idempotent; no decision or letter can bypass required approvals.

### M5 — student information system
- Implement enrolment, courses, lecturers, timetable, attendance, assessments, grades, transcript and student self-service.
- Acceptance: role-based test matrix and registrar/lecturer/student acceptance tests pass.

### M6 — communications and operational maturity
- Email templates, retry dashboard, reports, monitoring, backup drills, retention and privacy workflows.
- SMS only after the admissions system is operating and the institution approves the provider and message policy.

## 8. Institutional decisions required before policy-dependent implementation

The codebase must not invent:
- Official institution name/branding and whether this deployment represents Kumba Campus only or CBTS-wide administration.
- Current programmes, departments, qualification names, admission cycles and programme-specific requirements.
- Application stages, entrance exam timing, medical clearance, referee count/type, faith/pledge wording and who validates final admission.
- Fee amounts, currencies, payment deadlines, refund policy and whether fees differ by cycle/programme.
- Matricule format and the point at which it is assigned.
- Student academic calendar, grading scale, attendance rules, course structure and transcript format.
- Data retention, privacy contact, document retention and access policy.
- Initial registrar/admin account owners and approval process.

## 9. Security and launch rule

A feature is not launch-ready merely because its page renders. Every sensitive workflow needs server-side authorization, validation, audit logging, tests, operational ownership and recovery procedures. Never use production credentials in CI. Never seed fake people, real-looking decisions, fees or institutional policies into production.
