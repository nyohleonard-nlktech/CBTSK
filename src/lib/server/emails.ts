import "server-only";
import { createHash, createHmac } from "node:crypto";
import { siteUrl } from "@/lib/paths";
import { query } from "./database";
import { renderEmail, type EmailData } from "./email-templates";
import { env } from "./env";

type QueuedEmail = { id: string; recipient: string; template_key: string; payload: EmailData };
const batchSize = 10;

/** Referee links are stored only in this form, so a copy of the database cannot be used to open them. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Sends the emails that are due. The database queues each email together with the change that causes it,
 * so a failed delivery never loses one. Runs after each change and once a day; running it twice is safe.
 */
export async function deliverQueuedEmails(timeLimit = 30_000): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  if (!env.email()) return result; // They stay queued until email is set up.
  const stopAt = Date.now() + timeLimit;
  while (Date.now() < stopAt) {
    const batch = await query<QueuedEmail>("select * from app_private.claim_emails($1)", [batchSize]);
    if (batch.length === 0) break;
    for (const email of batch) {
      const error = await deliver(email).then(() => null, (reason) => (reason instanceof Error ? reason.message : "Unknown failure"));
      await query("select app_private.finish_email($1,$2)", [email.id, error]);
      if (error) result.failed += 1;
      else result.sent += 1;
    }
  }
  return result;
}

async function deliver(email: QueuedEmail): Promise<void> {
  const data = email.template_key === "referee_request" ? await createRefereeLink(email.id, String(email.payload.referee_id)) : email.payload;
  if (!data) return; // The referee was removed, or has already answered.
  await send(email.recipient, renderEmail(email.template_key, data, siteUrl), email.id);
}

/**
 * Makes the secret link at the moment of sending, so it never sits in the queue. The same email always
 * gives the same link, so a second attempt cannot break a link that has already arrived.
 */
async function createRefereeLink(emailId: string, refereeId: string): Promise<EmailData | null> {
  const token = createHmac("sha256", env.cookieSecret()!).update(`referee:${emailId}`).digest("hex");
  const [names] = await query<{ referee_name: string; applicant_name: string }>("select * from app_private.create_referee_invite($1,$2)", [refereeId, hashToken(token)]);
  return names ? { referee: names.referee_name, applicant: names.applicant_name, token } : null;
}

async function send(to: string, message: { subject: string; text: string }, idempotencyKey: string): Promise<void> {
  const { apiKey, from } = env.email()!;
  const response = await fetch(process.env.RESEND_API_URL ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ from, to: [to], ...message }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`The email service answered with status ${response.status}`);
}
