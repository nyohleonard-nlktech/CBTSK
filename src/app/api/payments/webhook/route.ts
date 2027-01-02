import { after } from "next/server";
import { deliverQueuedEmails } from "@/lib/server/emails";
import { ApiError, readJson, respond } from "@/lib/server/http";
import { settleByReference } from "@/lib/server/payments";

/**
 * Fapshi calls this address when a payment changes. The message is treated only as a hint:
 * settleByReference() asks Fapshi directly, so a forged message cannot mark anything as paid.
 */
export async function POST(request: Request) {
  return respond(async () => {
    const { transId } = await readJson(request);
    if (typeof transId !== "string" || transId.length > 100) throw new ApiError(400, "Invalid request.");
    const status = await settleByReference(transId);
    if (status === "paid") after(deliverQueuedEmails);
    return { received: true };
  });
}
