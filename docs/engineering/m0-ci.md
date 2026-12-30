# M0 — Engineering safety foundation

## Continuous integration

The `.github/workflows/ci.yml` workflow runs on pull requests targeting `main`, pushes to `main` and the current development branch prefixes, and manual dispatches.

The workflow installs the exact dependency graph from `package-lock.json` with `npm ci`, then runs:

1. `npm run lint`
2. `npm test`
3. `npm run build`
4. `npm run typecheck`

The type-check runs after the Next.js build because Next.js generates route/type declarations during the build.

## Current test limitation

The existing portal integration tests require a dedicated, isolated Supabase test project and the following GitHub Actions secrets (or equivalent local environment variables):

- `CBTS_TEST_SUPABASE_URL`
- `CBTS_TEST_SERVICE_ROLE_KEY`
- `CBTS_TEST_ANON_KEY`

Do not use production credentials for automated tests. Until a dedicated test project is configured, the integration test suite may report skipped tests. A green CI run without those credentials proves lint/build/type-check health, but it does **not** prove the admissions database workflows or RLS policies.

Do not add production credentials to repository files, workflow YAML, issue comments, or chat.

## Local verification (PowerShell)

```powershell
npm ci
npm run lint
npm test
npm run build
npm run typecheck
```

## Next M0 work

- Add deterministic database authorization tests against an isolated PostgreSQL/Supabase test environment.
- Review and remediate dependency advisories in a separate, lockfile-reviewed change. Avoid `npm audit fix --force` because it may introduce breaking major upgrades.
- Replace or reconcile the current deployment workflow only after the intended Cloudflare deployment target and build mode are confirmed.
