import { env, portalIsReady } from "@/lib/server/env";
import { respond } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Which services are switched on. Says only yes or no, never a value. */
export async function GET() {
  return respond(async () => ({
    portal: portalIsReady(),
    documents: Boolean(env.storage()),
    emails: Boolean(env.email()),
    dailyJob: Boolean(env.cronSecret()),
    onlinePayments: Boolean(env.fapshi()),
  }));
}
