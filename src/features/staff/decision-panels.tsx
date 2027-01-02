"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { ApplicationRow, ExamOutcome } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { ActionForm } from "./action-form";
import type { Review } from "./application-review";
import { statusChanges, type StatusChange } from "./status-changes";

type PanelProps = { application: ApplicationRow; onDone: () => Promise<void> };

export function DecisionPanel({ application, onDone }: PanelProps) {
  const { db } = useSession();
  const [chosen, setChosen] = useState<StatusChange | null>(null);
  const [note, setNote] = useState("");
  const changes = statusChanges[application.status];
  const waitingForApplicant = ["draft", "awaiting_information"].includes(application.status);

  return (
    <div className="space-y-4">
      {application.status_note && <p className="border-l-4 border-gold pl-3"><span className="block text-muted">Last message to the applicant</span>{application.status_note}</p>}
      {changes.length === 0
        ? <p className="text-muted">{waitingForApplicant ? "The applicant is still working on this application. You can act once it is submitted." : "This person is enrolled. Nothing is left to decide."}</p>
        : <div className="grid gap-2">{changes.map((change) => <Button key={change.to} tone={change.tone} onClick={() => { setNote(""); setChosen(change); }}>{change.action}</Button>)}</div>}
      {chosen && (
        <Modal title={`${chosen.action}?`} onClose={() => setChosen(null)}>
          <ActionForm
            action={() => db.rpc("admin_set_application_status", { p_application_id: application.id, p_status: chosen.to, p_note: note.trim() || null })}
            onDone={async () => { setChosen(null); await onDone(); }}
            submitLabel={chosen.action} tone={chosen.tone} disabled={chosen.noteRequired && !note.trim()}
          >
            <TextAreaField label="Message to the applicant" optional={!chosen.noteRequired} hint="They get it by email and see it on their application page." rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
          </ActionForm>
        </Modal>
      )}
    </div>
  );
}

/** Shows what was paid, or records a fee that was paid at the bursary. */
export function FeePanel({ application, onDone }: PanelProps) {
  const { db } = useSession();
  const payments = useQuery(useCallback(
    () => db.from("payments").select("id,provider,provider_reference,status,amount_minor,updated_at,invoices!inner(invoice_number,application_id)")
      .eq("invoices.application_id", application.id).order("created_at", { ascending: false }), [db, application.id]));
  const fee = useQuery(useCallback(
    () => db.from("fee_schedules").select("amount_minor").eq("programme_id", application.programme_id ?? "").eq("cycle_id", application.cycle_id)
      .eq("fee_code", "application").eq("active", true).maybeSingle(), [db, application.programme_id, application.cycle_id]));
  const [receipt, setReceipt] = useState("");
  const successful = payments.data?.filter((payment) => payment.status === "succeeded") ?? [];
  const mismatchWarning = payments.data?.some((payment) => payment.status === "cancelled") && (
    <Notice tone="warning"><p>An online payment arrived that does not match the fee. Check it with the payment provider, and refund it if needed.</p></Notice>
  );

  if (payments.loading || fee.loading) return <Loading />;
  if (payments.failed) return <p className="text-danger">The payments could not be loaded.</p>;
  if (successful.length > 0) {
    return (
      <div className="space-y-4">
        {mismatchWarning}
        {successful.length > 1 && <Notice tone="warning" title="Paid more than once"><p>Check both payments and refund one.</p></Notice>}
        {successful.map((payment) => (
          <p key={payment.id}><strong>{formatMoney(payment.amount_minor)}</strong> paid on {formatDate(payment.updated_at)}.
            <span className="block break-words text-muted">{payment.provider === "bursary" ? "Bursary receipt" : "Online payment"} {payment.provider_reference?.replace("bursary:", "")}. Invoice {payment.invoices.invoice_number}.</span>
          </p>
        ))}
      </div>
    );
  }
  if (!application.programme_id) return <p className="text-muted">No programme chosen yet, so there is no fee.</p>;
  if (!fee.data) return <p className="text-danger">{fee.failed ? "The fee could not be loaded." : "No fee is set for this programme. Add it under Settings."}</p>;
  return (
    <div className="space-y-4">
      <p>Fee due: <strong>{formatMoney(fee.data.amount_minor)}</strong></p>
      {mismatchWarning}
      <ActionForm
        action={() => db.rpc("admin_record_bursary_payment", { p_application_id: application.id, p_receipt_number: receipt })}
        onDone={async () => { await Promise.all([payments.reload(), onDone()]); }}
        submitLabel="Record payment" tone="secondary" disabled={!receipt.trim()}
      >
        <TextField label="Bursary receipt number" hint="Record it only after the full fee is received." value={receipt} onChange={(event) => setReceipt(event.target.value)} />
      </ActionForm>
    </div>
  );
}

const outcomeOptions: { value: ExamOutcome; label: string }[] = [
  { value: "pending", label: "Has a place" },
  { value: "pass", label: "Passed" },
  { value: "fail", label: "Failed" },
  { value: "absent", label: "Absent" },
  { value: "exempt", label: "Excused from the exam" },
];

export function ExamPanel({ application, exam, sessions, onDone }: PanelProps & Pick<Review, "exam" | "sessions">) {
  const { db } = useSession();
  const [sessionId, setSessionId] = useState(exam?.exam_session_id ?? "");
  const noSessions = sessions.length === 0;
  const [outcome, setOutcome] = useState<ExamOutcome>(exam?.outcome ?? (noSessions ? "exempt" : "pending"));
  const [score, setScore] = useState(exam?.score?.toString() ?? "");
  const hasScore = outcome === "pass" || outcome === "fail";

  return (
    <ActionForm
      action={() => db.rpc("admin_save_exam_result", {
        p_application_id: application.id, p_session_id: outcome === "exempt" ? null : sessionId || null, p_outcome: outcome, p_score: hasScore ? Number(score) : null,
      })}
      onDone={onDone} submitLabel="Save exam" tone="secondary"
    >
      {noSessions && <p className="text-muted">Add a session on the Exams page to give this person a place.</p>}
      <SelectField label="Result" options={noSessions ? outcomeOptions.filter(({ value }) => value === "exempt") : outcomeOptions} value={outcome} onChange={(event) => setOutcome(event.target.value as ExamOutcome)} />
      {outcome !== "exempt" && (
        <SelectField label="Session" required placeholder="Choose a session" options={sessions.map((item) => ({ value: item.id, label: `${item.name}, ${formatDateTime(item.starts_at)}` }))} value={sessionId} onChange={(event) => setSessionId(event.target.value)} />
      )}
      {hasScore && <TextField label="Score out of 100" type="number" min={0} max={100} step="0.01" required value={score} onChange={(event) => setScore(event.target.value)} />}
    </ActionForm>
  );
}

/** Gives an admitted applicant a matricule, or corrects a student's number. */
export function EnrolmentPanel({ application, student, onDone }: PanelProps & Pick<Review, "student">) {
  if (application.status === "admitted") return <Enrol application={application} onDone={onDone} />;
  if (student) return <CorrectMatricule application={application} current={student.matricule} onDone={onDone} />;
  return <p className="text-muted">You can enrol this person as a student after they are admitted.</p>;
}

function Enrol({ application, onDone }: PanelProps) {
  const { db } = useSession();
  const suggested = useQuery(useCallback(() => db.rpc("admin_suggest_matricule", { p_application_id: application.id }, { get: true }), [db, application.id]));
  const [typed, setTyped] = useState<string | null>(null);
  const matricule = typed ?? suggested.data ?? "";
  return (
    <ActionForm
      action={() => db.rpc("admin_enrol_student", { p_application_id: application.id, p_matricule: matricule })}
      onDone={onDone} submitLabel="Enrol as student" disabled={!matricule.trim()}
    >
      <TextField label="Matricule" hint="The next free number is filled in. The student gets it by email." value={matricule} onChange={(event) => setTyped(event.target.value)} />
    </ActionForm>
  );
}

function CorrectMatricule({ application, current, onDone }: PanelProps & { current: string }) {
  const { db } = useSession();
  const [number, setNumber] = useState(current);
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{current}</p>
      <details>
        <summary className="text-link min-h-11 py-2">Correct this number</summary>
        <ActionForm
          action={() => db.rpc("admin_correct_matricule", { p_application_id: application.id, p_matricule: number, p_reason: reason })}
          onDone={onDone} submitLabel="Save new number" tone="secondary" disabled={!reason.trim() || number.trim().toUpperCase() === current}
        >
          <TextField label="Matricule" value={number} onChange={(event) => setNumber(event.target.value)} />
          <TextField label="Reason" hint="Kept in the record. The old number still finds this student." value={reason} onChange={(event) => setReason(event.target.value)} />
        </ActionForm>
      </details>
    </div>
  );
}
