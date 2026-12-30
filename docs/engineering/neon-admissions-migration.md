# Neon admissions integration: verified migration baseline

**Status:** migration not complete; this document records the verified source/target contract before implementation.

## Runtime and data ownership

The current Next.js application is configured with `output: "export"` and is deployed as static assets. The applicant and registrar clients use `@supabase/supabase-js` in the browser. Authentication, database reads/writes, RPC calls, storage and email invocation are therefore still coupled to Supabase.

The target Neon project is provisioned, and its `app-dev` branch contains the campus schema and Neon Auth schema. Provisioning does not prove that the application is connected to Neon. A static export cannot host the authenticated server-side API needed to protect database credentials and enforce staff permissions.

**Migration rule:** do not expose a Neon connection string, database credential, service key or privileged token to browser code. All database operations must pass through a server runtime which validates the caller's Neon Auth session and authorizes the operation.

## Verified incompatibilities

| Concern | Existing applicant/registrar portal | Neon `app-dev` schema | Required work |
|---|---|---|---|
| Browser data access | Supabase browser client | PostgreSQL tables | Replace with server API; no browser DB credentials |
| Identity | Supabase Auth user UUID | Neon Auth / `neon_auth` | Implement and verify session validation and stable user ID mapping |
| Profile | `profiles.id`, `first_name`, `last_name`, `role` | `user_profiles.user_id`, `email`, `display_name`; role assignments in `user_role_assignments` | Add profile adapter and role authorization |
| Application owner | `applications.user_id` | `applications.applicant_user_id` | Map through an explicit repository contract |
| Application cardinality | one application per user (`user_id UNIQUE`) | multiple applications per applicant/cycle model | Preserve multiple cycles and applications |
| Application status | uppercase enum: `DRAFT`, `SUBMITTED`, etc. | lowercase text with expanded workflow states | Explicit status mapping; never cast blindly |
| Progress | `step_progress` | `application_step_progress` | Map key/status/data and test upsert/read |
| Education | `education` | `education_records` | Map fields and validate year/grade |
| Referees | `kind/name/status` | `full_name/relationship/invitation_status` | Map lifecycle and invitation token workflow |
| Documents | `documents.storage_path`, Supabase Storage | `application_documents.object_key`, scan/review states | Implement private object storage and signed upload/download; preserve quarantine |
| Submission | Supabase RPC `submit_application` | no verified equivalent in frontend | Transactional server command with completeness and cycle checks |
| Registrar actions | Supabase RPCs for status, exam and matricule | review/decision/audit tables | Staff-only service with audit events and validation |
| Notifications | Supabase Edge Functions | `email_outbox` exists in Neon schema | Durable outbox, idempotency, retries and provider adapter (email provider later) |

## Verified code paths still coupled to Supabase

- `src/lib/supabase/client.ts` creates the browser client from `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `src/app/apply/login/LoginClient.tsx` calls Supabase Auth for signup, sign-in and password reset.
- `src/app/apply/step/[stepKey]/StepEditor.tsx` reads and writes Supabase tables for application steps, programmes, referees, documents, fees and exams.
- `src/app/apply/dashboard/DashboardClient.tsx` reads applicant/profile/progress data and invokes Supabase RPCs and Edge Functions.
- `src/app/admin/applications/AdminApplicationsClient.tsx` reads staff roles and application data and invokes registrar RPCs.
- `supabase/functions/*` contains the existing email, referee, document and payment handlers.

The current `tests/portal.integration.test.mjs` creates Supabase Auth users and tests Supabase RLS/RPC behavior. It is skipped unless dedicated test Supabase credentials are configured. It is not a Neon integration test.

## Target application boundaries

1. **Authentication boundary:** Neon Auth issues sessions; a server-side verifier validates session tokens using the branch's published JWKS and trusted-origin policy. The app maps the verified subject to `user_profiles.user_id`. No role is trusted from browser-supplied metadata.
2. **Authorization boundary:** every applicant query scopes by the authenticated subject. Registrar, finance and administrator operations require server-side role checks from `user_role_assignments`. Privileged roles are never self-assigned at signup.
3. **Data boundary:** typed server repositories own applications, step progress, education, referees, documents, payments, reviews, decisions and audit events. Route handlers validate input and use transactions for multi-table commands.
4. **Document boundary:** objects remain private and quarantined until validation/scanning. Browser clients receive short-lived, object-specific upload/download URLs only after authorization.
5. **Notification boundary:** business transactions enqueue an outbox event. A separate worker delivers it with retries and idempotency; admission decisions and application submission must not depend on synchronous email-provider availability.
6. **Runtime boundary:** replace static-only hosting with a tested server-capable Cloudflare runtime before adding database-backed route handlers. Keep preview isolated from production.

## Acceptance tests required before calling admissions ready

- Signup creates/links exactly one profile and applicant role; cannot grant registrar/admin to self.
- Sign-in, session refresh, sign-out and expired/invalid-token handling work through the deployed runtime.
- Applicant A cannot read or mutate Applicant B's applications, progress, referees or documents.
- Applicant can create multiple applications in distinct cycles where policy permits; duplicate application in the same cycle is rejected transactionally.
- Draft step save/read round-trips JSON and status; invalid step keys and malformed payloads are rejected.
- Submission checks all configured required steps/documents/referees and an open cycle, then atomically changes status and writes an outbox event.
- Registrar can search and review; applicant cannot call registrar commands even by direct HTTP request.
- Decision creation and institutional validation are separate, audited transitions; decision/letter issuance is idempotent.
- Notification outbox retries transient failures, prevents duplicate delivery and records permanent failure for operations review.
- Document upload enforces size/type, private access, ownership and quarantine; rejected/infected files cannot be downloaded.
- Tests run against an isolated Neon branch and the actual server runtime, not only mocked repositories or the old Supabase project.

## Current gate

Do not claim backend migration, applicant notifications, or production readiness until the above server runtime, identity mapping, repositories, authorization, storage and end-to-end acceptance tests are implemented and verified. Do not remove the legacy Supabase implementation until a tested replacement is deployed and data migration/rollback are rehearsed.
