import { NextResponse } from "next/server";
import { authHandlers } from "@/lib/server/auth";
import { portalIsReady } from "@/lib/server/env";

type Context = { params: Promise<{ path: string[] }> };

/** The only sign-in features the site uses. Everything else that Neon Auth offers stays closed. */
const allowedPaths = [
  "get-session", "sign-in/email", "sign-up/email", "sign-out",
  "email-otp/send-verification-otp", "email-otp/verify-email", "email-otp/reset-password",
];

async function handle(request: Request, context: Context): Promise<Response> {
  if (!allowedPaths.includes((await context.params).path.join("/"))) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (!portalIsReady()) return NextResponse.json({ code: "PORTAL_NOT_READY" }, { status: 503 });
  return authHandlers()[request.method as "GET" | "POST"](request, context);
}

export { handle as GET, handle as POST };
