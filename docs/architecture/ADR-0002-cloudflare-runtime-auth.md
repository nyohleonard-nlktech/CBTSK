# ADR-0002: Revalidate Cloudflare runtime and authentication choices

> Replaced by [ADR-0003](ADR-0003-vercel-and-neon.md).
- Status: Proposed for proof-of-concept; no production deployment approved
- Date: 2026-12-30
- Supersedes: The OpenNext-first wording in ADR-0001 where it describes the default Cloudflare path

## Context

The initial architecture note identified Next.js on Cloudflare Workers through OpenNext as the candidate. Current Cloudflare documentation now recommends vinext as the default route for Next.js applications on Workers. Cloudflare describes vinext as beta and explicitly recommends running its compatibility check and reviewing the compatibility dashboard before migrating an existing production application. OpenNext remains documented for existing applications where a compatibility gap prevents migration.

The repository currently uses Next.js 16, React 19, App Router, static export, Supabase browser clients and Supabase Edge Functions. It is not safe to replace `output: "export"` and deploy based only on a successful compile. The portal requires trusted request-time server operations, private file access and authenticated database access.

## Current documented options

### Cloudflare runtime

1. **vinext (preferred first proof-of-concept)** — Cloudflare's current recommended path for new and migrating Next.js applications on Workers. It preserves much of the existing Next.js project structure and supports server routes/actions and Cloudflare bindings, but is beta. Test the actual repository routes, components, dependencies, image handling, auth and deployment behavior before choosing it.
2. **OpenNext for Cloudflare (fallback/compatibility option)** — supports Next.js App Router and server features and has a documented migration path for existing projects. Cloudflare now positions it as the maintenance path when vinext cannot yet support a required compatibility case.
3. **Static Next.js export on Pages** — remains suitable for a static public brochure site, but cannot provide the trusted server runtime required for the integrated admissions and student system.

### Neon connectivity

Cloudflare documents Hyperdrive as the recommended connection path to Neon and supports standard PostgreSQL drivers through Hyperdrive. The Neon serverless driver is another option. Select by testing the chosen ORM/driver and transaction behavior in the selected Workers runtime. Do not expose database credentials to browser code.

### Authentication

Neon Auth offers a Next.js integration and documents Edge Runtime/Cloudflare compatibility, but its server toolkit is marked beta in its current repository documentation. Auth.js is a runtime-agnostic alternative with database adapters including Neon. Neither is approved by this ADR. Build a small isolated proof-of-concept for email verification, password reset, secure cookies/session invalidation, role lookup and authorization in the actual Workers runtime before selecting.

## Decision

- Do not install or configure a production runtime adapter yet.
- Create a compatibility proof-of-concept branch or isolated test app using vinext first.
- Keep OpenNext as the fallback if vinext fails a required feature or dependency.
- Evaluate Neon Hyperdrive with the PostgreSQL driver/ORM used by the application.
- Compare Neon Auth and Auth.js using a security-focused acceptance matrix; do not assume database connectivity equals complete authentication/authorization.
- Keep the current Supabase integration intact until the replacement slice is implemented, tested and approved.
- Do not remove the GitHub Pages deployment workflow until the new Workers build and preview deployment have been verified and the cutover is explicitly approved.

## Proof-of-concept acceptance criteria

- Existing public routes build and render without broken navigation or asset paths.
- Server route handlers execute in local Workers preview and remote non-production preview.
- A server-only database query reaches a Neon development database through Hyperdrive or the selected supported driver.
- Auth sign-in, email verification, password reset, sign-out and session expiry work end to end.
- Every request derives the user identity from a verified server session.
- Role checks run on the server and cannot be bypassed by editing client state.
- Cross-applicant data access is denied by automated tests.
- Private R2 upload/download is authorized and signed URLs expire.
- CI runs build, lint, type-check and tests without production secrets.
- A rollback path to the current static site is documented before any live cutover.

## Official references reviewed

- Cloudflare Next.js on Workers: https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- Cloudflare OpenNext adapter: https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- Cloudflare Neon integration: https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/
- Cloudflare Hyperdrive: https://developers.cloudflare.com/hyperdrive/
- Neon Auth integration notes: https://github.com/neondatabase/neon-js/tree/main/packages/auth
- Auth.js documentation: https://authjs.dev/getting-started

Documentation is time-sensitive; re-check compatibility and supported versions at implementation time.
