import "server-only";
import { env } from "./env";
import { ApiError } from "./http";

/** Mobile money and card payments through Fapshi (https://docs.fapshi.com). */

type FapshiStatus = "CREATED" | "PENDING" | "SUCCESSFUL" | "FAILED" | "EXPIRED";

function settings() {
  const keys = env.fapshi();
  if (!keys) throw new ApiError(503, "Online payment is not available yet. Pay at the bursary.");
  // Fapshi's test keys start with FAK_TEST_ and work only on its test service, where no real money moves.
  const address = process.env.FAPSHI_BASE_URL ?? (keys.key.startsWith("FAK_TEST_") ? "https://sandbox.fapshi.com" : "https://live.fapshi.com");
  return { address, headers: { apiuser: keys.user, apikey: keys.key, "Content-Type": "application/json" } };
}

async function call(path: string, body?: object): Promise<Record<string, unknown>> {
  const { address, headers } = settings();
  const response = await fetch(`${address}${path}`, {
    method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Fapshi answered with status ${response.status}`);
  return response.json();
}

export async function createCheckout(details: { amount: number; email: string; paymentId: string; returnUrl: string; purpose: string }) {
  const answer = await call("/initiate-pay", {
    amount: details.amount, email: details.email, externalId: details.paymentId, redirectUrl: details.returnUrl, message: details.purpose,
  });
  const { transId, link } = answer;
  if (typeof transId !== "string" || typeof link !== "string" || !link.startsWith("https://")) throw new Error("Fapshi sent an incomplete checkout.");
  return { reference: transId, link };
}

/** After "failed" the same payment page can still be used. Only "expired" is final (Fapshi closes a page after 24 hours). */
export async function paymentStatus(reference: string): Promise<{ outcome: "paid" | "pending" | "failed" | "expired"; amount: number }> {
  const answer = await call(`/payment-status/${encodeURIComponent(reference)}`);
  const status = answer.status as FapshiStatus;
  if (answer.transId !== reference || typeof answer.amount !== "number") throw new Error("Fapshi sent an unexpected payment status.");
  const outcomes = { SUCCESSFUL: "paid", FAILED: "failed", EXPIRED: "expired" } as const;
  const outcome = status in outcomes ? outcomes[status as keyof typeof outcomes] : "pending";
  return { outcome, amount: answer.amount };
}
