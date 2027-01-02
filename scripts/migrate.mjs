// npm run db:migrate: brings the database in .env.local up to date. Safe to run again.
import { readFileSync, readdirSync } from "node:fs";
import { connect } from "./connect.mjs";

const folder = "database/migrations";
const database = await connect();

await database.query(`
  create schema if not exists app_private;
  create table if not exists app_private.schema_migrations(name text primary key, applied_at timestamptz not null default now());`);

// Databases made before this script existed already have the first file.
await database.query(`
  insert into app_private.schema_migrations(name)
  select '0001_initial_schema.sql' where to_regclass('public.applications') is not null on conflict do nothing`);

const { rows } = await database.query("select name from app_private.schema_migrations");
const applied = new Set(rows.map((row) => row.name));
const waiting = readdirSync(folder).filter((name) => name.endsWith(".sql") && !applied.has(name)).sort();

/** Either the whole file is stored, or nothing is. */
async function run(path, name) {
  try {
    await database.query("begin");
    await database.query(readFileSync(path, "utf8"));
    if (name) await database.query("insert into app_private.schema_migrations(name) values($1)", [name]);
    await database.query("commit");
    console.log(`Done: ${path}`);
  } catch (error) {
    await database.query("rollback");
    console.error(`Nothing from ${path} was stored.\n${error.message}`);
    process.exit(1);
  }
}

for (const name of waiting) await run(`${folder}/${name}`, name);
await run("database/seed.sql");
await database.query("notify pgrst, 'reload schema'");
await database.end();
if (waiting.length > 0) console.log("Now open Neon Console > Data API and choose “Refresh schema cache”. Until then the website cannot see the changes.");
