// Runs the real migrations in an in-memory PostgreSQL (PGlite), so the rules are tested
// without a Neon account, a network connection or any secret.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const folder = join(import.meta.dirname, "../../database");

// The parts of a Neon project that the migrations rely on: Neon Auth and the Data API.
export const neonStandIn = `
  create role anonymous; create role authenticated;
  create schema auth; create schema neon_auth;
  grant usage on schema auth to anonymous, authenticated;
  create table neon_auth."user"(id uuid primary key default gen_random_uuid(), name text not null, email text not null unique, "emailVerified" boolean not null default false);
  create function auth.user_id() returns text language sql stable
    as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub' $$;
`;

export async function createDatabase() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(neonStandIn);
  for (const file of readdirSync(join(folder, "migrations")).sort()) await db.exec(readFileSync(join(folder, "migrations", file), "utf8"));
  await db.exec(readFileSync(join(folder, "seed.sql"), "utf8"));

  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const one = async (sql, params) => (await rows(sql, params))[0];

  /** Runs a query exactly as a signed-in browser would: limited role, own identity, row level security on. */
  const as = async (userId, sql, params) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await db.exec(`set role authenticated; select set_config('request.jwt.claims', '${claims}', false);`);
    try {
      return await rows(sql, params);
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claims', '', false);");
    }
  };

  const signUp = async (email, { verified = true } = {}) => {
    const user = await one(`insert into neon_auth."user"(name,email,"emailVerified") values('Grace Ngwa',$1,$2) returning id`, [email, verified]);
    const [started] = await as(user.id, "select public.start_application() as id");
    return { userId: user.id, email, applicationId: started.id };
  };

  const makeStaff = async (email, role) => {
    const user = await one(`insert into neon_auth."user"(name,email,"emailVerified") values('Staff Member',$1,true) returning id`, [email]);
    await db.query("insert into public.user_profiles(user_id,email,display_name) values($1,$2,'Staff Member')", [user.id, email]);
    await db.query("insert into public.user_role_assignments(user_id,role_code) values($1,$2)", [user.id, role]);
    return { userId: user.id, email };
  };

  return { db, rows, one, as, signUp, makeStaff, close: () => db.close() };
}
