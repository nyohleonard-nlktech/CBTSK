# ADR-0003: Run on Vercel with Neon

- Status: Accepted for development on the Neon branch `portal-dev`; production needs institutional sign-off
- Date: 2026-12-30
- Supersedes: the Cloudflare proposals in ADR-0001 and ADR-0002, and Supabase

## Decision

- The site runs as a normal Next.js server on Vercel, not as exported files.
- Neon provides the database, sign-in (Neon Auth), the Data API and private file storage.
- The browser talks only to our own server. Session cookies therefore belong to our address, which Safari requires, and no key reaches the browser.
- Reads and simple changes go through the Data API with the person’s own token, so row level security always applies. Work that needs a secret has its own route.
- Payments use Fapshi. Emails use Resend.

## Consequences

- GitHub Pages and the Cloudflare preview are removed, because they cannot run this server.
- Uploads are limited to 4 MB by Vercel’s request limit. Large photos are made smaller in the browser first.
- Neon’s and Vercel’s free plans have limits. Check them against expected use before opening.
