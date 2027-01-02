import { requireUser } from "@/lib/server/auth";
import { requireOwnInvoice } from "@/lib/server/database";
import { ApiError, readJson, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { startSchoolPayment } from "@/lib/server/payments";

/** Starts a checkout for part or all of a school fee. The database checks the amount against what is still to pay. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const { invoiceId, amount } = await readJson(request);
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) throw new ApiError(400, "Enter an amount in whole francs.");
    const invoice = await requireOwnInvoice(requireUuid(invoiceId), userId);
    return { checkoutUrl: await startSchoolPayment(invoice.id, amount, invoice.email, `${request.headers.get("origin")}/student/fees`) };
  });
}
