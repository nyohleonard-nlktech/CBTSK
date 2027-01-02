import "server-only";
import { NextResponse } from "next/server";

/** An expected problem, with a message that the visitor may see. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Runs a route and turns problems into JSON. Unexpected details go to the log, never to the visitor. */
export async function respond(work: () => Promise<object | Response>): Promise<Response> {
  try {
    const result = await work();
    return result instanceof Response ? result : NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
    // Messages with this code are written for people; see database/migrations/0002_admissions_portal.sql.
    if (isDatabaseError(error) && error.code === "22023") return NextResponse.json({ error: `${error.message}.` }, { status: 409 });
    console.error("[api]", error instanceof Error ? error.message : "Unknown failure");
    return NextResponse.json({ error: "Something went wrong. Try again later." }, { status: 500 });
  }
}

function isDatabaseError(error: unknown): error is Error & { code: string } {
  return error instanceof Error && "code" in error && typeof error.code === "string";
}

/** Cookies are sent automatically, so a change must come from our own pages, not from another website. */
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) throw new ApiError(403, "This request did not come from our website.");
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Invalid request.");
  return body as Record<string, unknown>;
}

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function requireUuid(value: unknown): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) throw new ApiError(400, "Invalid request.");
  return value;
}
