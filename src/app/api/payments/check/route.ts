import { after } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { requireOwnApplication } from "@/lib/server/database";
import { deliverQueuedEmails } from "@/lib/server/emails";
import { readJson, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { checkLatestPayment } from "@/lib/server/payments";

/** Answers "has my payment arrived?" without waiting for Fapshi's message. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const application = await requireOwnApplication(requireUuid((await readJson(request)).applicationId), userId);
    const status = await checkLatestPayment({ applicationId: application.id });
    if (status === "paid") after(deliverQueuedEmails);
    return { status };
  });
}
