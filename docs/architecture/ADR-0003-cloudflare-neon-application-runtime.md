# ADR-0003: Server runtime for the CBTSK application

- **Status:** Accepted for implementation, subject to preview compatibility tests
- **Date:** 2026-12-30
- **Decision owners:** CBTSK engineering

## Context

CBTSK currently uses Next.js 16.4.5 with `output: "export"`. Its applicant and registrar experiences call Supabase directly from browser components. The target platform is Cloudflare Workers with Neon PostgreSQL and Neon Auth. Admissions requires authenticated server-side database access, authorization, transactions, private document access and durable notification processing. A static export cannot provide those server capabilities.

Cloudflare currently recommends vinext as its default path for Next.js on Workers. Its OpenNext documentation remains available for maintaining existing Next.js applications and lists support for Next.js 16, App Router, route handlers, SSR and server actions. Because CBTSK is an existing Next.js application with substantial custom portal code, the migration must compare both paths through a compatibility spike rather than assume either adapter is production-ready for this codebase.

## Decision

1. Keep the existing Next.js application and App Router; do not rewrite the portal as a separate application.
2. Remove static-only export as part of a separately tested runtime migration.
3. Run a non-destructive vinext compatibility spike and an OpenNext compatibility spike on isolated branches/previews. Compare successful build, App Router/dynamic route behavior, assets, server route handling, required Node APIs and Neon driver compatibility.
4. Select the adapter that passes the real application compatibility gates with the least migration risk; do not treat vendor recommendation alone as proof of compatibility.
5. Do not deploy a production Worker or change the production hostname as part of the compatibility spike.
6. Use server-only database access to Neon. Browser components must call authenticated server routes/actions; no Neon connection string or privileged key may be exposed through `NEXT_PUBLIC_*`.
7. Validate Neon Auth session tokens server-side using the branch's JWKS endpoint and enforce trusted origins. Derive the user identity from the verified session, then resolve application roles from the database.
8. Use private object storage for application documents and signed, short-lived object operations. Documents remain quarantined until a trusted scan/review workflow marks them safe.
9. Use a transactional email outbox. Application submission and decision transactions enqueue notification events; delivery happens asynchronously with retries and idempotency. Email-provider setup is a later configuration task and must not block the core transaction.

## Adapter selection

Cloudflare recommends vinext for Next.js on Workers, while documenting OpenNext as a path for existing OpenNext applications. OpenNext documents Next.js 16 support and its App Router, Route Handlers, SSR and Server Actions. The project should test both options against CBTSK's actual routes and dependencies before selecting one. No adapter is approved for production until its compatibility spike and deployed smoke tests pass.

## Consequences

- The current static Cloudflare preview Worker is only a hosting proof of concept; it is not the production application runtime.
- Existing browser Supabase calls must be replaced incrementally by typed server-side repositories and API routes.
- Supabase Auth, Storage, RPCs and Edge Functions must not be removed until their Neon/Cloudflare replacements pass acceptance tests and data migration/rollback has been rehearsed.
- The application needs isolated Neon branch credentials and Cloudflare preview secrets for automated integration tests. These are deployment configuration, not committed source files.
- The team must explicitly test session expiry, applicant isolation, staff authorization, transaction rollback, notification retries and private document access.

## Verification gates

- The selected adapter builds successfully on the repository's locked Next.js version; both adapters have recorded compatibility results.
- Worker preview starts and serves the public site and applicant route correctly.
- A protected server route rejects missing, expired and invalid sessions.
- A Neon integration test creates and reads a test application using the verified session subject.
- Cross-applicant reads and applicant-to-registrar privilege escalation are denied.
- CI runs lint, type-check, unit tests, runtime build and integration tests against isolated resources.
- Production deployment is blocked until every gate passes.
