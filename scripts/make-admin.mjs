// npm run make-admin -- person@example.com
// Gives the first administrator access. After that, administrators add staff under Staff > Settings.
import { connect } from "./connect.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Add the email address: npm run make-admin -- person@example.com");
  process.exit(1);
}
const database = await connect();
const { rows: [person] } = await database.query(`select id::text, name, "emailVerified" as verified from neon_auth."user" where lower(email)=$1`, [email]);

if (!person?.verified) {
  console.error(person ? "This person has not confirmed their email yet." : "Nobody has an account with this email. Create one on /apply/login first.");
  process.exitCode = 1;
} else {
  await database.query("insert into public.user_profiles(user_id,email,display_name) values($1,$2,$3) on conflict do nothing", [person.id, email, person.name]);
  await database.query("insert into public.user_role_assignments(user_id,role_code) values($1,'admin') on conflict do nothing", [person.id]);
  await database.query("select app_private.drop_empty_draft($1)", [person.id]);
  console.log(`${person.name} is now an administrator. Open /admin.`);
}
await database.end();
