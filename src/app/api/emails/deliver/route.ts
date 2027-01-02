import { timingSafeEqual } from "node:crypto";
import { deliverQueuedEmails } from "@/lib/server/emails";
import { env } from "@/lib/server/env";
import { ApiError, respond } from "@/lib/server/http";
import { reconcilePayments } from "@/lib/server/payments";

export const maxDuration = 300;

/** The daily job: sends emails that are still waiting, then checks open payments. Vercel calls it once a day (vercel.json) with CRON_SECRET. */
export async function GET(request: Request) {
  return respond(async () => {
    const expected = Buffer.from(`Bearer ${env.cronSecret() ?? ""}`);
    const given = Buffer.from(request.headers.get("authorization") ?? "");
    if (!env.cronSecret() || given.length !== expected.length || !timingSafeEqual(given, expected)) throw new ApiError(401, "Not allowed.");
    const emails = await deliverQueuedEmails(100_000);
    const payments = env.fapshi() ? await reconcilePayments() : null;
    return { payments, emails };
  });
}
