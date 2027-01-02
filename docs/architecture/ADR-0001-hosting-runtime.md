# ADR-0001: Hosting and application runtime transition

> Replaced by [ADR-0003](ADR-0003-vercel-and-neon.md).
- Status: Proposed; production deployment decision not yet approved
- Date: 2026-12-30
- Scope: CBTSK single-institution website and admissions portal

## Context

The current application is a Next.js App Router project configured with `output: "export"`. The current deployment workflow targets GitHub Pages, while `wrangler.jsonc` describes a Cloudflare static-assets deployment. The admissions portal currently depends on Supabase browser SDK, database policies/RPCs, Storage and Edge Functions.

A static export does not provide a trusted Next.js server runtime for request-time authorization, server actions, route handlers or private server-side database access. A future move from Supabase to Neon therefore cannot be treated as changing only the database URL.

## Options

### A. Keep static export and Supabase temporarily

Advantages:
- Preserves the existing admissions implementation while safety and workflow defects are addressed.
- Avoids an untested, all-at-once rewrite of authentication, storage and payment handling.
- Allows public website work to proceed independently.

Trade-offs:
- Sensitive operations must continue to rely on correctly designed Supabase RLS, SQL functions and Edge Functions.
- Does not establish the desired Neon-based architecture.

### B. Move to a full-stack Next.js runtime on Cloudflare

Candidate components:
- Next.js deployed to Cloudflare Workers using the currently supported OpenNext adapter.
- Neon PostgreSQL, with a Cloudflare-supported connection strategy such as Hyperdrive where appropriate.
- Private object storage using Cloudflare R2, with server-authorized uploads/downloads and a malware-scanning lifecycle.
- Explicit server-side authorization and audit logging.
- Auth provider selected after a proof-of-concept validates email verification, password reset, session handling, role management and security requirements.

Advantages:
- Provides a trusted server boundary for database access and authorization.
- Supports the intended Neon and R2 direction.
- Can host public pages and authenticated admissions workflows in one application.

Trade-offs:
- Requires deliberate replacement of Supabase Auth, PostgREST/browser database access, RLS assumptions, Edge Functions and Storage.
- Requires migration planning if any real applicant data exists.
- Adds operational responsibility for auth, authorization, backups, private file access, monitoring and payment webhooks.

## Recommendation

Use Option A only as a temporary stabilization state. Validate Option B with a minimal deployment and authentication/database/storage proof-of-concept before migrating production admissions workflows.

Do not remove the Supabase implementation or run destructive migrations until the institution confirms whether a live Supabase project contains applicant records and a verified backup/export exists.

## Decision gates before implementation

1. Confirm whether a live Supabase project contains real applicant data, and identify the data owner and approved migration window.
2. Confirm the Cloudflare account and target zone/domain, and verify the connected account can create/deploy Workers and Pages resources.
3. Test the current OpenNext/Next.js version compatibility and document exact build/deploy commands.
4. Compare auth options against required verification, password reset, role, session and admin workflows.
5. Define a server-side authorization matrix for applicant, referee, registrar and administrator actions.
6. Define private file upload, access, scanning, retention and deletion controls.
7. Define database backup, restore and rollback procedures.
8. Verify payment provider API and webhook contracts before enabling real collections.

## Consequences

No production hosting, authentication, database, storage or payment configuration is changed by this ADR. It records the direction and the gates required for a safe decision.
