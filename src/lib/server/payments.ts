import "server-only";
import { query } from "./database";
import { createCheckout, paymentStatus } from "./fapshi";
import { ApiError } from "./http";

type PaymentRow = { id: string; status: string; provider_reference: string | null; checkout_url: string | null; amount_minor: number; currency: string; created_at: Date };
/** Longer than a request to Fapshi can take. */
const preparationTime = 60_000;
const checksAtOnce = 10;

export type PaymentOutcome = "paid" | "pending" | "failed" | "expired" | "mismatch" | "none";

const paymentColumns = "pay.id, pay.status, pay.provider_reference, pay.checkout_url, pay.amount_minor, pay.currency, pay.created_at";

/**
 * Asks Fapshi about one payment and stores the answer. The webhook, the "I have paid" button and a new
 * checkout all come through here, so a fee counts as paid only after Fapshi itself confirms the amount.
 */
async function settle(payment: PaymentRow): Promise<PaymentOutcome> {
  if (payment.status === "succeeded") return "paid";
  if (payment.status === "cancelled") return "mismatch"; // Money arrived, but not the right amount.
  // Without a reference nobody was ever sent to a payment page.
  if (!payment.provider_reference) return payment.status === "pending" ? "pending" : "failed";
  // A payment marked as failed is asked about too, in case the applicant paid late.
  const { outcome, amount } = await paymentStatus(payment.provider_reference);
  if (outcome === "pending" || outcome === "failed") return outcome;
  const [{ result }] = await query<{ result: PaymentOutcome }>(
    "select app_private.settle_payment($1,$2,$3,$4,$5) as result",
    [payment.id, outcome === "paid", amount, payment.currency, `fapshi:${payment.provider_reference}:${outcome}`]);
  return outcome === "expired" ? "expired" : result;
}

type InvoiceOwner = { applicationId: string } | { invoiceId: string };

async function latestPayment(owner: InvoiceOwner): Promise<PaymentRow | undefined> {
  // School fees also hold payments that staff entered by hand, which have nothing to check at Fapshi.
  const [condition, id] = "invoiceId" in owner ? ["pay.provider='fapshi' and pay.invoice_id=$1", owner.invoiceId] : ["invoice.application_id=$1", owner.applicationId];
  const [payment] = await query<PaymentRow>(
    `select ${paymentColumns} from public.payments pay join public.invoices invoice on invoice.id=pay.invoice_id
     where ${condition} order by pay.created_at desc limit 1`, [id]);
  return payment;
}

export async function checkLatestPayment(owner: InvoiceOwner): Promise<PaymentOutcome> {
  const payment = await latestPayment(owner);
  return payment ? settle(payment) : "none";
}

export async function settleByReference(reference: string): Promise<PaymentOutcome> {
  const [payment] = await query<PaymentRow>(`select ${paymentColumns} from public.payments pay where provider='fapshi' and provider_reference=$1`, [reference]);
  if (!payment) throw new ApiError(404, "Payment not found.");
  return settle(payment);
}

/** Returns a page where the applicant can pay. Continues an open checkout instead of starting a second one. */
export async function startPayment(applicationId: string, email: string, returnUrl: string): Promise<string> {
  const earlier = await latestPayment({ applicationId });
  if (earlier) {
    const outcome = await settle(earlier);
    if (outcome === "paid") throw new ApiError(409, "The fee is already paid.");
    if (outcome === "mismatch") throw new ApiError(409, "Your earlier payment needs a check by the Registrar. Do not pay again.");
    if (earlier.status === "pending" && outcome !== "expired") {
      if (earlier.checkout_url) return earlier.checkout_url;
      if (Date.now() - earlier.created_at.getTime() < preparationTime) throw new ApiError(409, "The payment page is being prepared. Try again in a minute.");
      // Contact with Fapshi was lost before it answered, so there is no page to go back to.
      await markFailed(earlier.id);
    }
  }

  const [payment] = await query<PaymentRow>("select * from app_private.begin_payment($1,'fapshi')", [applicationId]);
  return openCheckout(payment, { email, returnUrl, purpose: "CBTS application fee" });
}

/** The same for part or all of a school fee. A new amount replaces a checkout that was not finished. */
export async function startSchoolPayment(invoiceId: string, amount: number, email: string, returnUrl: string): Promise<string> {
  const earlier = await latestPayment({ invoiceId });
  if (earlier?.status === "pending") {
    const outcome = await settle(earlier);
    if (outcome === "paid") throw new ApiError(409, "Your earlier payment has just arrived. Check what is still to pay.");
    if (outcome !== "expired") {
      if (earlier.checkout_url && earlier.amount_minor === amount) return earlier.checkout_url;
      if (!earlier.checkout_url && Date.now() - earlier.created_at.getTime() < preparationTime) throw new ApiError(409, "The payment page is being prepared. Try again in a minute.");
      await markFailed(earlier.id);
    }
  }
  const [payment] = await query<PaymentRow>("select * from app_private.begin_school_payment($1,$2,'fapshi')", [invoiceId, amount]);
  return openCheckout(payment, { email, returnUrl, purpose: "CBTS school fees" });
}

async function openCheckout(payment: PaymentRow, details: { email: string; returnUrl: string; purpose: string }): Promise<string> {
  try {
    const checkout = await createCheckout({ amount: payment.amount_minor, paymentId: payment.id, ...details });
    await query("update public.payments set provider_reference=$2, checkout_url=$3, updated_at=now() where id=$1", [payment.id, checkout.reference, checkout.link]);
    return checkout.link;
  } catch (error) {
    await markFailed(payment.id);
    if (error instanceof ApiError) throw error;
    console.error("[payments]", error instanceof Error ? error.message : "Checkout failed");
    throw new ApiError(502, "The payment service is not answering. Nothing was charged. Try again later, or pay at the bursary.");
  }
}

/**
 * Fapshi reports a payment only once. This daily check finds the ones whose message never arrived,
 * including payments that finished after the applicant had already paid at the bursary.
 */
export async function reconcilePayments(): Promise<{ checked: number; unanswered: number }> {
  const recent = await query<PaymentRow>(
    `select ${paymentColumns} from public.payments pay where provider='fapshi'
       and (status='pending' or (status='failed' and provider_reference is not null and created_at>now()-interval '3 days'))
     order by created_at limit 100`);
  let unanswered = 0;
  for (let start = 0; start < recent.length; start += checksAtOnce) {
    await Promise.all(recent.slice(start, start + checksAtOnce).map(async (payment) => {
      try {
        const isOld = Date.now() - payment.created_at.getTime() > preparationTime;
        if (!payment.provider_reference && isOld) await markFailed(payment.id);
        else await settle(payment);
      } catch (error) {
        unanswered += 1;
        console.error("[payments]", error instanceof Error ? error.message : "Check failed");
      }
    }));
  }
  return { checked: recent.length, unanswered };
}

async function markFailed(paymentId: string): Promise<void> {
  await query("update public.payments set status='failed', updated_at=now() where id=$1 and status='pending'", [paymentId]);
}
