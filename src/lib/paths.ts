/** Public address of the site. On Vercel it is known automatically; elsewhere set NEXT_PUBLIC_SITE_URL. */
export const siteUrl = (
  // An empty setting counts as no setting.
  process.env.NEXT_PUBLIC_SITE_URL?.trim()
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");
