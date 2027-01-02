"use client";

import { useCallback, useEffect } from "react";
import { Notice } from "@/components/ui/notice";
import { Badge, type BadgeTone } from "@/components/ui/status-badge";
import { Loading, LoadProblem, useSession } from "@/features/session/session";
import { formatDate, formatMoney } from "@/lib/format";
import { callApi } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { cameroonDate } from "@/lib/week";
import { describeBalance } from "./balance";
import { PayOnline } from "./pay-online";
import { useStudent } from "./student-shell";

type Payment = { id: string; provider: string; provider_reference: string | null; amount_minor: number; status: string; updated_at: string };
type Fee = { id: string; label: string | null; invoice_number: string; due_on: string | null; amount_due_minor: number; payments: Payment[] };

export function FeesPage() {
  const { db } = useSession();
  const { student, refresh } = useStudent();
  const fees = useQuery(useCallback(
    () => db.from("invoices").select("id,label,invoice_number,due_on,amount_due_minor,payments(id,provider,provider_reference,amount_minor,status,updated_at)")
      .eq("student_user_id", student.user_id).neq("status", "void").order("created_at", { ascending: false }), [db, student.user_id]));
  const services = useQuery(useCallback(() => callApi<{ onlinePayments: boolean }>("/api/status", { method: "GET" }), []));

  // Phones can show this page again exactly as it was when the student left it for the payment page.
  useEffect(() => {
    const onReturn = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("pageshow", onReturn);
    return () => window.removeEventListener("pageshow", onReturn);
  }, []);

  if (fees.loading || services.loading) return <Loading />;
  if (!fees.data) return <LoadProblem title="Your school fees could not be loaded" onRetry={() => void fees.reload()} />;

  const balance = describeBalance(Number(student.balance));
  // If the answer did not come, paying at the bursary always works.
  const online = services.data?.onlinePayments ?? false;
  const reload = async () => { await Promise.all([fees.reload(), refresh()]); };
  return (
    <div className="space-y-6">
      <h1 className="text-4xl">School fees</h1>
      <div className="card p-6">
        <p className="text-muted">{balance.label}</p>
        <p className="mt-1 font-display text-4xl text-crest">{balance.value}</p>
      </div>
      {Number(student.balance) > 0 && (
        <Notice title={online ? "Pay online or at the bursary" : "Pay at the bursary"}>
          <p>At the bursary, give your matricule, <strong>{student.matricule}</strong>. This page changes when the bursary records your payment.</p>
        </Notice>
      )}
      {fees.data.length === 0
        ? <p className="card p-8 text-center text-muted">You have no school fees yet.</p>
        : fees.data.map((fee) => <FeeCard key={fee.id} fee={fee} online={online} reload={reload} />)}
    </div>
  );
}

function feeState(paid: number, remaining: number, overdue: boolean): { label: string; tone: BadgeTone } {
  if (remaining <= 0) return { label: "Paid", tone: "good" };
  if (overdue) return { label: "Overdue", tone: "bad" };
  return paid > 0 ? { label: "Partly paid", tone: "attention" } : { label: "Not paid", tone: "neutral" };
}

function FeeCard({ fee, online, reload }: { fee: Fee; online: boolean; reload: () => Promise<void> }) {
  const received = fee.payments.filter((payment) => payment.status === "succeeded").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const pending = fee.payments.find((payment) => payment.status === "pending");
  const paid = received.reduce((sum, payment) => sum + Number(payment.amount_minor), 0);
  const remaining = Number(fee.amount_due_minor) - paid;
  const overdue = remaining > 0 && fee.due_on !== null && fee.due_on < cameroonDate(new Date());
  const state = feeState(paid, remaining, overdue);
  const balance = describeBalance(remaining);
  const facts = [
    ["Amount", formatMoney(Number(fee.amount_due_minor))], ["Paid", formatMoney(paid)], [balance.label, balance.value], ["Due date", formatDate(fee.due_on)],
  ];

  return (
    <section aria-labelledby={`fee-${fee.id}`} className="card space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`fee-${fee.id}`} className="text-2xl">{fee.label ?? "School fee"}</h2>
          <p className="text-muted">Invoice {fee.invoice_number}</p>
        </div>
        <Badge tone={state.tone}>{state.label}</Badge>
      </div>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
      {overdue && <p className="font-semibold text-danger">The due date has passed. {formatMoney(remaining)} is still to pay.</p>}
      {online && <PayOnline invoiceId={fee.id} remaining={remaining} pendingAmount={pending ? Number(pending.amount_minor) : null} reload={reload} />}
      <ReceivedPayments payments={received} />
    </section>
  );
}

const methods: Record<string, string> = { bursary: "Bursary", scholarship: "Scholarship", fapshi: "Online" };

function ReceivedPayments({ payments }: { payments: Payment[] }) {
  if (payments.length === 0) return <p className="text-muted">No payments received yet.</p>;
  return (
    <div>
      <h3 className="font-sans font-bold">Payments received</h3>
      <ul className="mt-2 divide-y divide-line border-t border-line">
        {payments.map((payment) => (
          <li key={payment.id} className="flex flex-wrap justify-between gap-x-6 py-3">
            <div className="min-w-0">
              <p>{formatDate(payment.updated_at)}, {methods[payment.provider] ?? "Other"}</p>
              {/* The database stores "bursary:1234"; the student knows only the number. */}
              {payment.provider_reference && <p className="break-all text-muted">Reference: {payment.provider_reference.replace(/^(bursary|scholarship):/, "")}</p>}
            </div>
            <p className="font-semibold">{formatMoney(Number(payment.amount_minor))}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
