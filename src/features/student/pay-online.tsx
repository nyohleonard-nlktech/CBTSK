"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice, type NoticeTone } from "@/components/ui/notice";
import { formatMoney } from "@/lib/format";
import { callApi } from "@/lib/data/client";

type PaymentOutcome = "paid" | "pending" | "failed" | "expired" | "mismatch" | "none";
const outcomes: Record<PaymentOutcome, { tone: NoticeTone; text: string }> = {
  paid: { tone: "success", text: "Payment received." },
  pending: { tone: "info", text: "The payment is not confirmed yet. Mobile money can take a few minutes." },
  failed: { tone: "error", text: "The payment did not go through. You can try again." },
  expired: { tone: "info", text: "That payment page has expired and nothing was charged. Start again." },
  mismatch: { tone: "warning", text: "Your payment needs a check by the bursary. Do not pay again; contact the bursary." },
  none: { tone: "info", text: "No payment has been started yet." },
};
/** The payment service does not take less, unless less is all that remains. */
const smallestPayment = 100;

type PayOnlineProps = {
  invoiceId: string;
  remaining: number;
  /** The amount of a payment that was started but is not confirmed, or null. */
  pendingAmount: number | null;
  reload: () => Promise<void>;
};

/** Pays part or all of one fee on the payment provider's page, and asks whether the money arrived. */
export function PayOnline({ invoiceId, remaining, pendingAmount, reload }: PayOnlineProps) {
  // Null until the student types, so the suggestion follows what is still to pay.
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "starting" | "checking">("");
  const [message, setMessage] = useState<{ tone: NoticeTone; text: string } | null>(null);
  const amount = typedAmount ?? String(pendingAmount ?? remaining);
  const smallest = Math.min(smallestPayment, remaining);

  async function pay(event: FormEvent) {
    event.preventDefault();
    setBusy("starting");
    const { data, error } = await callApi<{ checkoutUrl: string }>("/api/school-payments/start", { body: { invoiceId, amount: Number(amount) } });
    if (error === null) return window.location.assign(data.checkoutUrl);
    setMessage({ tone: "error", text: error });
    // The server may have just found out that an earlier payment arrived.
    await reload();
    setBusy("");
  }

  async function check() {
    setBusy("checking");
    const { data, error } = await callApi<{ status: PaymentOutcome }>("/api/school-payments/check", { body: { invoiceId } });
    setMessage(error !== null ? { tone: "error", text: error } : outcomes[data.status]);
    setTypedAmount(null);
    await reload();
    setBusy("");
  }

  return (
    <div className="space-y-4">
      {message && <Notice tone={message.tone}><p>{message.text}</p></Notice>}
      {remaining > 0 && (
        <form onSubmit={pay} className="space-y-4">
          {pendingAmount !== null && (
            <Notice title={`You started a payment of ${formatMoney(pendingAmount)}`}><p>If you have paid, choose “I have paid”. Do not pay again.</p></Notice>
          )}
          <TextField
            label="Amount to pay in CFA" hint={`From ${formatMoney(smallest)} to ${formatMoney(remaining)}. You pay with mobile money on the payment provider’s page.`}
            type="number" inputMode="numeric" required min={smallest} max={remaining} step={1} fieldClassName="max-w-sm"
            value={amount} onChange={(event) => setTypedAmount(event.target.value)}
          />
          <div className="flex flex-wrap gap-3">
            {pendingAmount !== null && <Button disabled={busy !== ""} busyLabel={busy === "checking" && "Checking…"} onClick={check}>I have paid</Button>}
            <Button type="submit" tone={pendingAmount !== null ? "secondary" : "primary"} disabled={busy !== ""} busyLabel={busy === "starting" && "Opening payment page…"}>
              {pendingAmount !== null ? "Continue payment" : "Pay online"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
