"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, type NoticeTone } from "@/components/ui/notice";
import { Loading, LoadProblem, useSession } from "@/features/session/session";
import { formatDate, formatMoney } from "@/lib/format";
import { callApi } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "../application-context";
import { ChooseProgrammeFirst } from "./choose-programme-first";

type PaymentOutcome = "paid" | "pending" | "failed" | "expired" | "mismatch" | "none";
const outcomes: Record<PaymentOutcome, { tone: NoticeTone; text: string }> = {
  paid: { tone: "success", text: "Payment received." },
  pending: { tone: "info", text: "The payment is not confirmed yet. Mobile money can take a few minutes." },
  failed: { tone: "error", text: "The payment did not go through. You can try again." },
  expired: { tone: "info", text: "That payment page has expired and nothing was charged. Start again." },
  mismatch: { tone: "warning", text: "Your payment needs a check by the Registrar. Do not pay again; contact the admissions office." },
  none: { tone: "info", text: "No payment has been started yet." },
};

export function PaymentStep() {
  const { application, isComplete } = useApplication();
  if (isComplete("payment")) return <Receipt />;
  if (!application.programme_id) return <ChooseProgrammeFirst reason="The fee depends on your programme." />;
  return <PayFee programmeId={application.programme_id} />;
}

function PayFee({ programmeId }: { programmeId: string }) {
  const { db } = useSession();
  const { application, editable, refresh } = useApplication();
  const fee = useQuery(useCallback(
    () => db.from("fee_schedules").select("amount_minor").eq("programme_id", programmeId).eq("cycle_id", application.cycle_id)
      .eq("fee_code", "application").eq("active", true).maybeSingle(), [db, programmeId, application.cycle_id]));
  const started = useQuery(useCallback(
    () => db.from("payments").select("id,invoices!inner(application_id)").eq("invoices.application_id", application.id).eq("status", "pending"), [db, application.id]));
  const services = useQuery(useCallback(() => callApi<{ onlinePayments: boolean }>("/api/status", { method: "GET" }), []));
  const [busy, setBusy] = useState<"" | "starting" | "checking">("");
  const [message, setMessage] = useState<{ tone: NoticeTone; text: string } | null>(null);

  async function pay() {
    setBusy("starting");
    const { data, error } = await callApi<{ checkoutUrl: string }>("/api/payments/start", { body: { applicationId: application.id } });
    if (error === null) return window.location.assign(data.checkoutUrl);
    setMessage({ tone: "error", text: error });
    setBusy("");
  }

  async function check() {
    setBusy("checking");
    const { data, error } = await callApi<{ status: PaymentOutcome }>("/api/payments/check", { body: { applicationId: application.id } });
    setMessage(error !== null ? { tone: "error", text: error } : outcomes[data.status]);
    await Promise.all([started.reload(), refresh()]);
    setBusy("");
  }

  // Phones can show this page again exactly as it was when the applicant left it for the payment page.
  useEffect(() => {
    const onReturn = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("pageshow", onReturn);
    return () => window.removeEventListener("pageshow", onReturn);
  }, []);

  if (fee.loading || started.loading || services.loading) return <Loading />;
  if (fee.failed || started.failed || services.failed) {
    return <LoadProblem title="The fee could not be loaded" onRetry={() => void Promise.all([fee.reload(), started.reload(), services.reload()])} />;
  }
  const inProgress = Boolean(started.data?.length);
  const online = services.data?.onlinePayments;
  return (
    <div className="space-y-6">
      <div className="card p-6">
        <p className="text-muted">Application fee for {application.programmes?.name}</p>
        <p className="mt-1 font-display text-4xl text-crest">{fee.data ? formatMoney(fee.data.amount_minor) : "Not set yet"}</p>
        <p className="mt-3">This fee is not refunded.</p>
      </div>
      {message && <Notice tone={message.tone}><p>{message.text}</p></Notice>}
      {editable && fee.data && online && (
        <div className="space-y-3">
          <p>Pay on the payment provider’s page with mobile money, then come back here.</p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy !== ""} busyLabel={busy === "starting" && "Opening payment page…"} onClick={pay}>{inProgress ? "Continue payment" : "Pay online"}</Button>
            {inProgress && <Button tone="secondary" disabled={busy !== ""} busyLabel={busy === "checking" && "Checking…"} onClick={check}>I have paid</Button>}
          </div>
        </div>
      )}
      <Notice title={online ? "Or pay at the bursary" : "Pay at the bursary"}>
        <p>Give your application number, <strong>{application.application_number}</strong>. This page changes when the bursary records your receipt.</p>
      </Notice>
    </div>
  );
}

function Receipt() {
  const { db } = useSession();
  const { application } = useApplication();
  const paid = useQuery(useCallback(
    () => db.from("payments").select("amount_minor,updated_at,invoices!inner(invoice_number,application_id)")
      .eq("invoices.application_id", application.id).eq("status", "succeeded").order("updated_at").limit(1).maybeSingle(), [db, application.id]));
  const facts = paid.data && [
    ["Invoice", paid.data.invoices.invoice_number], ["Amount", formatMoney(paid.data.amount_minor)], ["Date", formatDate(paid.data.updated_at)],
  ];
  return (
    <div className="space-y-6">
      <Notice tone="success" title="Your application fee is paid" />
      {facts && (
        <dl className="card grid gap-x-8 gap-y-4 p-5 sm:grid-cols-3">
          {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
        </dl>
      )}
    </div>
  );
}
