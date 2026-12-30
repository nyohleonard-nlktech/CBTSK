# M2 Neon development validation

- Date: 2026-12-30
- Repository branch: \`feat/integrated-campus-foundation\`
- Neon project: \`cbtsk\`
- Purpose: record verified development infrastructure state without exposing credentials.

## Verified branch state

| Neon branch | Purpose | Verified state |
|---|---|---|
| \`main\` (\`br-odd-bread-bgdv2woa\`) | Neon default branch | 38 public application tables |
| \`development\` (\`br-twilight-tree-bgf3vkg4\`) | Earlier empty branch | No application tables; not used as the active dev target |
| \`app-dev\` (\`br-weathered-smoke-bgxknync\`) | Active development branch | 38 public application tables and 9 \`neon_auth\` tables |

The \`app-dev\` branch contains no user profiles, applications, students or payments. It is the development target for the next integration slice. Do not point production traffic at it.

## Authentication status

Neon Auth is provisioned on \`app-dev\` using Better Auth. The inspected configuration currently has email/password enabled, sign-up enabled, email verification disabled, and no trusted origins configured.

This is a development-only configuration. Before public applicant registration is enabled:

1. Configure an institutional email sender and test delivery.
2. Require email verification and test verification expiry/replay.
3. Add only the approved production and preview origins.
4. Verify password reset, session revocation, secure cookies and sign-out.
5. Prove that role assignment is server-controlled and cannot be self-assigned.
6. Add automated tests for anonymous access and cross-applicant isolation.

No auth secret, database URL or token belongs in this document or in Git.

## Database contract checks

The checked-in \`0001_initial_schema.sql\` is the source of truth for the current schema. The test suite now asserts the most important invariants:

- One applicant may create applications in multiple admission cycles.
- Uploaded files start in \`quarantined\` state.
- Payment events have a unique provider event identifier.
- Admission decision and institutional validation are separate.
- Student conversion is tied uniquely to its source application.
- Privileged roles are seeded as role definitions, not automatically assigned to users.

These are static migration-contract tests. They do not replace live PostgreSQL integration tests or security tests against the deployed auth provider.

## Runtime decision

The repository remains on its existing Next.js build path while the Cloudflare Workers proof-of-concept is evaluated. Cloudflare's current Next.js guidance recommends checking an existing project with \`vinext check\`, then initializing vinext non-destructively so the current Next.js scripts remain available during comparison. Do not remove the existing static deployment workflow until a Workers preview passes route, auth, database, private-file and rollback acceptance tests.

## Next implementation gates

1. Run the new schema-contract tests in CI.
2. Run the repository's vinext compatibility check in a controlled branch.
3. Prove Neon Auth server-side session verification and RBAC in the actual Workers runtime.
4. Add a server-only Neon database adapter and test cross-applicant access controls.
5. Add private document storage only after the server authorization path is proven.
