# ADR-0003: Server runtime for the CBTSK application

- **Status:** Accepted for implementation, subject to preview compatibility tests
- **Date:** 2026-12-30
- **Decision owners:** CBTSK engineering

## Context

CBTSK currently uses Next.js 16.4.5 with `output: "export"`. Its applicant and registrar experiences call Supabase directly from browser components. The target platform is Cloudflare Workers with Neon PostgreSQL and Neon Auth. Admissions requires authenticated server-side database access, authorization, transactions, private document access and durable notification processing. A static export cannot provide those server capabilities.

Cloudflare's current guidance recommends vinext for new Next.js projects, but identifies vinext as beta and recommends running its compatibility checks before production migration. Cloudflare's OpenNext adapter documents support for Next.js 16 and the Next.js App Router, route handlers, SSR and server actions. The OpenNext adapter is the lower-risk migration candidate for this existing Next.js application, pending a real build and runtime test.

## Decision

1. Keep the existing Next.js application and App Router; do not rewrite the portal as a separate application.
2. Remove static-only export as part of a separately tested runtime migration.
3. Evaluate `@opennextjs/cloudflare` against the existing application on an isolated feature branch and Cloudflare preview Worker. Require a successful build and smoke tests for public routes, dynamic routes, assets and a server route before proceeding.
4. Do not deploy a production Worker or change the production hostname as part of the compatibility spike.
5. Use server-only database access to Neon. Browser components must call authenticated server routes/actions; no Neon connection string or privileged key may be exposed through `NEXT_PUBLIC_*`.
6. Validate Neon Auth session tokens server-side using the branch's JWKS endpoint and enforce trusted origins. Derive the user identity from the verified session, then resolve application roles from the database.
7. Use private object storage for application documents and signed, short-lived object operations. Documents remain quarantined until a trusted scan/review workflow marks them safe.
8. Use a transactional email outbox. Application submission and decision transactions enqueue notification events; delivery happens asynchronously with retries and idempotency. Email-provider setup is a later configuration task and must not block the core transaction.

## Why not vinext immediately?

vinext is Cloudflare's recommended direction for new Next.js projects, but the published guidance still calls it beta and requires compatibility checks before production adoption. CBTSK is an existing Next.js 16 application with a substantial portal and complex client components. OpenNext documents support for Next.js 16 and offers a lower-risk compatibility path. Re-evaluate vinext after the application is migrated and tested, or if OpenNext fails a required compatibility check.

## Consequences

- The current static Cloudflare preview Worker is only a hosting proof of concept; it is not the production application runtime.
- Existing browser Supabase calls must be replaced incrementally by typed server-side repositories and API routes.
- Supabase Auth, Storage, RPCs and Edge Functions must not be removed until their Neon/Cloudflare replacements pass acceptance tests and data migration/rollback has been rehearsed.
- The application needs isolated Neon branch credentials and Cloudflare preview secrets for automated integration tests. These are deployment configuration, not committed source files.
- The team must explicitly test session expiry, applicant isolation, staff authorization, transaction rollback, notification retries and private document access.

## Verification gates

- OpenNext build succeeds on the repository's locked Next.js version.
- Worker preview starts and serves the public site and applicant route correctly.
- A protected server route rejects missing, expired and invalid sessions.
- A Neon integration test creates and reads a test application using the verified session subject.
- Cross-applicant reads and applicant-to-registrar privilege escalation are denied.
- CI runs lint, type-check, unit tests, runtime build and integration tests against isolated resources.
- Production deployment is blocked until every gate passes.
