// npm run setup: creates .env.local on the first run, then says what is still missing.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { connect, readSettings } from "./connect.mjs";

if (!existsSync(".env.local")) {
  const secret = () => randomBytes(32).toString("base64");
  const text = readFileSync(".env.example", "utf8")
    .replace("NEON_AUTH_COOKIE_SECRET=", () => `NEON_AUTH_COOKIE_SECRET=${secret()}`)
    .replace("CRON_SECRET=", () => `CRON_SECRET=${secret()}`);
  writeFileSync(".env.local", text, { mode: 0o600 });
  console.log("Created .env.local with fresh cookie and cron secrets.\n");
}
readSettings();

const services = [
  { name: "Accounts and applications", needed: true, settings: ["NEON_AUTH_BASE_URL", "NEON_AUTH_COOKIE_SECRET", "NEON_DATA_API_URL", "DATABASE_URL"] },
  { name: "Document uploads", needed: true, settings: ["AWS_ENDPOINT_URL_S3", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"] },
  { name: "Emails", needed: true, settings: ["RESEND_API_KEY", "MAIL_FROM"] },
  { name: "Online payment", needed: false, settings: ["FAPSHI_API_USER", "FAPSHI_API_KEY"] },
];
for (const { name, needed, settings } of services) {
  const missing = settings.filter((setting) => !process.env[setting]?.trim());
  console.log(missing.length ? `[ ] ${name}: add ${missing.join(", ")}${needed ? "" : " (optional)"}` : `[x] ${name}`);
}

if (process.env.DATABASE_URL) {
  const database = await connect();
  const { rows: [{ ready }] } = await database.query("select to_regclass('public.portal_settings') is not null as ready");
  console.log(ready ? "[x] Database tables" : "[ ] Database tables: run “npm run db:migrate”");
  await database.end();
}
console.log("\nPaste missing values into .env.local. Then start the site with “npm run dev”.");
