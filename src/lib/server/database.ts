import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, types, type QueryResultRow } from "pg";
import { env } from "./env";
import { ApiError } from "./http";

// Amounts are whole francs, far below the largest safe number.
types.setTypeParser(types.builtins.INT8, Number);

let pool: Pool | null = null;

/**
 * Runs SQL as the database owner, who may do everything. Use it only for work that the browser must
 * never do itself, and always check first what the signed-in person is allowed to do.
 */
export async function query<Row extends QueryResultRow>(sql: string, values: unknown[] = []): Promise<Row[]> {
  if (!pool) {
    const connectionString = env.databaseUrl();
    if (!connectionString) throw new ApiError(503, "Online applications are not open yet.");
    pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    pool.on("error", (error) => console.error("[database]", error.message));
    attachDatabasePool(pool);
  }
  return (await pool.query<Row>(sql, values)).rows;
}

export type OwnApplication = { id: string; status: string; email: string; name: string; programme_id: string | null };

/** The application, only if it belongs to this person. */
export async function requireOwnApplication(applicationId: string, userId: string): Promise<OwnApplication> {
  const [application] = await query<OwnApplication>(
    `select app.id, app.status, app.programme_id, person.email, person.display_name as name
     from public.applications app join public.user_profiles person on person.user_id=app.applicant_user_id
     where app.id=$1 and app.applicant_user_id=$2`, [applicationId, userId]);
  if (!application) throw new ApiError(404, "Application not found.");
  return application;
}

export type OwnInvoice = { id: string; email: string };

/** A school fee, only if this person has to pay it. */
export async function requireOwnInvoice(invoiceId: string, userId: string): Promise<OwnInvoice> {
  const [invoice] = await query<OwnInvoice>(
    `select invoice.id, person.email from public.invoices invoice join public.user_profiles person on person.user_id=invoice.student_user_id
     where invoice.id=$1 and invoice.student_user_id=$2`, [invoiceId, userId]);
  if (!invoice) throw new ApiError(404, "Fee not found.");
  return invoice;
}

export function requireEditable(application: { status: string }): void {
  if (!["draft", "awaiting_information"].includes(application.status)) throw new ApiError(409, "A submitted application is locked.");
}
