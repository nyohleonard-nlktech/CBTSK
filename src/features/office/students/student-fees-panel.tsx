"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { DataClient } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { formatDate, formatMoney } from "@/lib/format";

const loadCharges = (db: DataClient, userId: string) => db.from("invoices")
  .select("id,invoice_number,label,due_on,amount_due_minor,status,payments(id,provider,provider_reference,amount_minor,status,created_at,updated_at)")
  .eq("student_user_id", userId).order("created_at", { ascending: false });

type Charge = NonNullable<Awaited<ReturnType<typeof loadCharges>>["data"]>[number];
type Payment = Charge["payments"][number];

const withStatus = (charge: Charge, status: string) => charge.payments.filter((payment) => payment.status === status);
const receivedFor = (charge: Charge) => withStatus(charge, "succeeded").reduce((sum, payment) => sum + Number(payment.amount_minor), 0);
const remainingOf = (charge: Charge) => Math.max(0, Number(charge.amount_due_minor) - receivedFor(charge));
const nameOf = (charge: Charge) => charge.label ?? "School fee";

type OpenForm = { type: "payment" | "cancel"; charge: Charge } | { type: "correct"; charge: Charge; payment: Payment };

/** What a student was charged and has paid. Records payments and cancels charges. */
export function StudentFeesPanel({ userId, onChange }: { userId: string; onChange: () => Promise<void> }) {
  const { db } = useSession();
  const charges = useQuery(useCallback(() => loadCharges(db, userId), [db, userId]));
  const [open, setOpen] = useState<OpenForm | null>(null);
  const [message, setMessage] = useState("");

  if (charges.loading) return <Loading />;
  if (!charges.data) return <Notice tone="error"><p>The fees could not be loaded. Reload the page to try again.</p></Notice>;
  const current = charges.data.filter((charge) => charge.status !== "void");

  function openForm(form: OpenForm) {
    setMessage("");
    setOpen(form);
  }
  async function finish(text: string) {
    setOpen(null);
    setMessage(text);
    await Promise.all([charges.reload(), onChange()]);
  }

  return (
    <div className="space-y-4">
      {/* Cancelled charges count here too: money can arrive after a charge was cancelled. */}
      <MismatchWarning charges={charges.data} />
      <p role="status" className="text-success">{message}</p>
      {current.length === 0 ? <p className="text-muted">This student has no charges. Fees are charged on the School fees page.</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {current.map((charge) => (
            <ChargeItem key={charge.id} charge={charge} onPay={() => openForm({ type: "payment", charge })} onCancel={() => openForm({ type: "cancel", charge })} onCorrect={(payment) => openForm({ type: "correct", charge, payment })} />
          ))}
        </ul>
      )}
      {open?.type === "payment" && (
        <Modal title="Record a payment" onClose={() => setOpen(null)}><PaymentForm charge={open.charge} onDone={() => finish("Payment recorded.")} /></Modal>
      )}
      {open?.type === "cancel" && (
        <Modal title="Cancel this charge?" onClose={() => setOpen(null)}><CancelForm charge={open.charge} onDone={() => finish("Charge cancelled.")} /></Modal>
      )}
      {open?.type === "correct" && (
        <Modal title="Cancel this entry?" onClose={() => setOpen(null)}><CorrectForm payment={open.payment} onDone={() => finish("Entry cancelled. Record the right payment now.")} /></Modal>
      )}
    </div>
  );
}

function MismatchWarning({ charges }: { charges: Charge[] }) {
  const mismatches = charges.flatMap((charge) => withStatus(charge, "cancelled").filter((payment) => !isEnteredByStaff(payment)).map((payment) => ({ charge, payment })));
  if (mismatches.length === 0) return null;
  return (
    <Notice tone="warning" title="Check these online payments">
      <p>Money arrived in a different amount than expected, or for a cancelled charge, so it is not counted. Ask the payment provider how much came in, then refund it or record it.</p>
      <ul className="list-disc pl-5">
        {mismatches.map(({ charge, payment }) => (
          <li key={payment.id}>{nameOf(charge)}, invoice {charge.invoice_number}: expected {formatMoney(Number(payment.amount_minor))} on {formatDate(payment.updated_at)}. Reference: {payment.provider_reference ?? "none"}.</li>
        ))}
      </ul>
    </Notice>
  );
}

type ChargeItemProps = { charge: Charge; onPay: () => void; onCancel: () => void; onCorrect: (payment: Payment) => void };

function ChargeItem({ charge, onPay, onCancel, onCorrect }: ChargeItemProps) {
  const received = withStatus(charge, "succeeded");
  const pending = withStatus(charge, "pending");
  const remaining = remainingOf(charge);
  const extra = receivedFor(charge) - Number(charge.amount_due_minor);
  const canCancel = received.length === 0 && pending.length === 0;

  return (
    <li className="space-y-3 py-5">
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <h3 className="break-words text-lg">{nameOf(charge)}</h3>
          <p className="text-muted">{formatMoney(Number(charge.amount_due_minor))}. Invoice {charge.invoice_number}. {charge.due_on ? `Due ${formatDate(charge.due_on)}.` : "No due date."}</p>
        </div>
        <p className="font-semibold">{remaining > 0 ? `${formatMoney(remaining)} to pay` : "Paid in full"}</p>
      </div>
      {received.length > 0 && <ul className="space-y-1">{received.map((payment) => (
        <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-4 break-words">
          {describePayment(payment)}
          {isEnteredByStaff(payment) && <button type="button" className="text-link min-h-11" aria-label={`Cancel the entry of ${formatMoney(Number(payment.amount_minor))}`} onClick={() => onCorrect(payment)}>Entered by mistake?</button>}
        </li>
      ))}</ul>}
      {extra > 0 && <p>{formatMoney(extra)} more than the fee was paid. It counts as credit for this student.</p>}
      {pending.map((payment) => (
        <Notice key={payment.id}><p>An online payment of {formatMoney(Number(payment.amount_minor))}, started on {formatDate(payment.created_at)}, is not finished yet.</p></Notice>
      ))}
      {(remaining > 0 || canCancel) && (
        <div className="flex flex-wrap gap-3">
          {remaining > 0 && <Button tone="secondary" aria-label={`Record payment for ${nameOf(charge)}, ${charge.invoice_number}`} onClick={onPay}>Record payment</Button>}
          {canCancel && <Button tone="danger" aria-label={`Cancel charge ${nameOf(charge)}, ${charge.invoice_number}`} onClick={onCancel}>Cancel charge</Button>}
        </div>
      )}
    </li>
  );
}

const methods: Record<string, string> = { bursary: "Bursary receipt", scholarship: "Scholarship" };
const isEnteredByStaff = ({ provider }: Payment) => provider in methods;

function describePayment({ amount_minor, provider, provider_reference, updated_at }: Payment): string {
  // Numbers recorded by hand are stored with the method in front, like "bursary:1234".
  const reference = provider_reference?.replace(`${provider}:`, "") ?? "";
  return `${formatMoney(Number(amount_minor))} received on ${formatDate(updated_at)}. ${methods[provider] ?? "Online payment"} ${reference}`;
}

type FormProps = { charge: Charge; onDone: () => Promise<void> };

function PaymentForm({ charge, onDone }: FormProps) {
  const { db } = useSession();
  const remaining = remainingOf(charge);
  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState<"bursary" | "scholarship">("bursary");
  const [reference, setReference] = useState("");

  return (
    <ActionForm
      action={() => db.rpc("admin_record_school_payment", { p_invoice_id: charge.id, p_amount: Number(amount), p_method: method, p_reference: reference.trim() })}
      onDone={onDone} submitLabel="Record payment" disabled={!reference.trim()}
    >
      <p>{nameOf(charge)}: {formatMoney(remaining)} to pay. The student gets an email.</p>
      {withStatus(charge, "pending").length > 0 && (
        <Notice tone="warning"><p>An online payment is not finished yet. Recording this payment closes it. If the online money still arrives, it is added too, and anything extra counts as credit.</p></Notice>
      )}
      <TextField label="Amount in CFA" type="number" inputMode="numeric" required min={Math.min(100, remaining)} max={remaining} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} />
      <SelectField
        label="How the money came" value={method} onChange={(event) => setMethod(event.target.value as typeof method)}
        options={[{ value: "bursary", label: "Paid at the bursary or bank" }, { value: "scholarship", label: "Scholarship" }]}
      />
      <TextField label="Receipt or reference number" required value={reference} onChange={(event) => setReference(event.target.value)} />
    </ActionForm>
  );
}

function CancelForm({ charge, onDone }: FormProps) {
  const { db } = useSession();
  const [reason, setReason] = useState("");
  return (
    <ActionForm
      action={() => db.rpc("admin_void_charge", { p_invoice_id: charge.id, p_reason: reason.trim() })}
      onDone={onDone} submitLabel="Cancel this charge" tone="danger" disabled={!reason.trim()}
    >
      <p>The student will no longer owe {formatMoney(Number(charge.amount_due_minor))} for {nameOf(charge)}. You cannot undo this, and charging this fee again will skip this student.</p>
      <TextField label="Reason" hint="Kept in the office record." required value={reason} onChange={(event) => setReason(event.target.value)} />
    </ActionForm>
  );
}

function CorrectForm({ payment, onDone }: { payment: Payment; onDone: () => Promise<void> }) {
  const { db } = useSession();
  const [reason, setReason] = useState("");
  return (
    <ActionForm
      action={() => db.rpc("admin_cancel_school_payment", { p_payment_id: payment.id, p_reason: reason.trim() })}
      onDone={onDone} submitLabel="Cancel this entry" tone="danger" disabled={!reason.trim()}
    >
      <p>{describePayment(payment)}. It will no longer count. After that you can record the right payment, also with the same number.</p>
      <TextField label="Reason" hint="Kept in the office record." required value={reason} onChange={(event) => setReason(event.target.value)} />
    </ActionForm>
  );
}
