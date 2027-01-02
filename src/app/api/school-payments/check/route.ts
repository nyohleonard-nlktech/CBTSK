import { after } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { requireOwnInvoice } from "@/lib/server/database";
import { deliverQueuedEmails } from "@/lib/server/emails";
import { readJson, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { checkLatestPayment } from "@/lib/server/payments";

/** Answers "has my payment arrived?" for one school fee. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const invoice = await requireOwnInvoice(requireUuid((await readJson(request)).invoiceId), userId);
    const status = await checkLatestPayment({ invoiceId: invoice.id });
    if (status === "paid") after(deliverQueuedEmails);
    return { status };
  });
}
