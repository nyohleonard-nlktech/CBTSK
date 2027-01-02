import "server-only";

/**
 * Every setting the server needs, read in one place. .env.example explains each one.
 * Values are read when they are used, so the site can be built without them.
 */
function read(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

export const env = {
  authUrl: () => read("NEON_AUTH_BASE_URL"),
  cookieSecret: () => read("NEON_AUTH_COOKIE_SECRET"),
  dataApiUrl: () => read("NEON_DATA_API_URL")?.replace(/\/$/, ""),
  databaseUrl: () => read("DATABASE_URL"),
  cronSecret: () => read("CRON_SECRET"),
  storage: () => {
    const endpoint = read("AWS_ENDPOINT_URL_S3")?.replace(/\/$/, "");
    const accessKeyId = read("AWS_ACCESS_KEY_ID");
    const secretAccessKey = read("AWS_SECRET_ACCESS_KEY");
    if (!endpoint || !accessKeyId || !secretAccessKey) return null;
    return { endpoint, accessKeyId, secretAccessKey, region: read("AWS_REGION") ?? "eu-central-1", bucket: read("DOCUMENTS_BUCKET") ?? "cbtsk-applicant-documents" };
  },
  email: () => {
    const apiKey = read("RESEND_API_KEY");
    const from = read("MAIL_FROM");
    return apiKey && from ? { apiKey, from } : null;
  },
  fapshi: () => {
    const user = read("FAPSHI_API_USER");
    const key = read("FAPSHI_API_KEY");
    return user && key ? { user, key } : null;
  },
};

/** The portal opens only when people can sign in and their answers can be stored. Neon Auth needs 32 characters or more. */
export function portalIsReady(): boolean {
  return Boolean(env.authUrl() && (env.cookieSecret()?.length ?? 0) >= 32 && env.dataApiUrl() && env.databaseUrl());
}
