"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { Notice } from "@/components/ui/notice";
import { Badge, StatusBadge } from "@/components/ui/status-badge";
import { answerOrder } from "@/features/applicant/schemas";
import { applicationSteps, type StepKey } from "@/features/applicant/steps";
import { Loading, useSession } from "@/features/session/session";
import { formatDate, humanize } from "@/lib/format";
import type { DataClient } from "@/lib/data/client";
import type { Json } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { DecisionPanel, EnrolmentPanel, ExamPanel, FeePanel } from "./decision-panels";
import { LetterPanel } from "@/features/office/documents/document-panels";
import { DocumentReview } from "./document-review";
import { useAccess } from "./staff-shell";

/** Everything staff need to judge one application, loaded together. */
async function loadReview(db: DataClient, applicationId: string) {
  const { data: application, error: notFound } = await db.from("applications")
    .select("*,campuses(name),programmes(name),study_calendars(name),admission_cycles(label),user_profiles(display_name,email,phone)").eq("id", applicationId).single();
  if (!application) return { data: null, error: notFound };

  const [steps, documents, labels, referees, blockers, exam, sessions, student] = await Promise.all([
    db.from("application_step_progress").select("step_key,status,data").eq("application_id", applicationId),
    db.from("application_documents").select("*").eq("application_id", applicationId).order("kind").order("uploaded_at"),
    db.from("programme_requirements").select("code,label").eq("cycle_id", application.cycle_id).eq("requirement_type", "document"),
    db.from("referees").select("*").eq("application_id", applicationId).order("relationship"),
    db.rpc("application_blockers", { p_application_id: applicationId }, { get: true }),
    db.from("entrance_exam_results").select("exam_session_id,outcome,score").eq("application_id", applicationId).maybeSingle(),
    db.from("entrance_exam_sessions").select("*").eq("cycle_id", application.cycle_id).neq("status", "cancelled").order("starts_at"),
    db.from("students").select("matricule").eq("source_application_id", applicationId).maybeSingle(),
  ]);
  const responses = await db.from("referee_responses").select("referee_id,recommendation").in("referee_id", referees.data?.map(({ id }) => id) ?? []);

  const error = [steps, documents, labels, referees, blockers, exam, sessions, student, responses].find((result) => result.error)?.error;
  if (error) return { data: null, error };
  return {
    error: null,
    data: {
      application,
      steps: steps.data ?? [],
      documents: (documents.data ?? []).map((item) => ({ ...item, label: labels.data?.find(({ code }) => code === item.kind)?.label ?? humanize(item.kind) })),
      referees: (referees.data ?? []).map((referee) => ({ ...referee, recommendation: responses.data?.find((item) => item.referee_id === referee.id)?.recommendation })),
      blockers: blockers.data ?? [],
      exam: exam.data ?? null,
      sessions: sessions.data ?? [],
      student: student.data ?? null,
    },
  };
}
export type Review = NonNullable<Awaited<ReturnType<typeof loadReview>>["data"]>;

export function ApplicationReview({ applicationId }: { applicationId: string }) {
  const { admissions } = useAccess();
  return admissions ? <FullReview applicationId={applicationId} /> : <FeeReview applicationId={applicationId} />;
}

function FullReview({ applicationId }: { applicationId: string }) {
  const { db } = useSession();
  const { data: review, loading, reload } = useQuery(useCallback(() => loadReview(db, applicationId), [db, applicationId]));
  if (loading) return <Loading label="Opening application…" />;
  if (!review) return <CannotOpen />;

  const { application, blockers, documents, exam, referees, sessions, steps, student } = review;
  return (
    <div className="space-y-6">
      <BackLink />
      <ReviewHeader application={application} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="space-y-6 lg:order-2">
          {/* The key makes each panel start fresh after its data changes. */}
          <Panel title="Decision"><DecisionPanel key={application.status} application={application} onDone={reload} /></Panel>
          <Panel title="Student"><EnrolmentPanel key={student?.matricule} application={application} student={student} onDone={reload} /></Panel>
          <Panel title="Admission letter"><LetterPanel key={application.status} applicationId={application.id} status={application.status} /></Panel>
          <Panel title="Application fee"><FeePanel application={application} onDone={reload} /></Panel>
          <Panel title="Entrance exam"><ExamPanel application={application} exam={exam} sessions={sessions} onDone={reload} /></Panel>
        </aside>
        <div className="space-y-6 lg:order-1">
          {blockers.length > 0 && (
            <Panel title="Still missing">
              <ul className="list-disc space-y-1 pl-5">
                {blockers.map(({ step_key, message }) => (
                  <li key={`${step_key}${message}`}>{step_key && <strong>{applicationSteps.find(({ key }) => key === step_key)?.label}: </strong>}{message}</li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Documents">
            {documents.length === 0 ? <p className="text-muted">No documents uploaded yet.</p> : (
              <>
                <p className="mb-2 text-muted">Files are not virus-scanned automatically. Open them on a protected computer.</p>
                <ul className="divide-y divide-line">{documents.map((item) => <DocumentReview key={item.id} document={item} onReviewed={reload} />)}</ul>
              </>
            )}
          </Panel>
          <Panel title="Recommendations">
            {referees.length === 0 ? <p className="text-muted">No referees named yet.</p> : (
              <ul className="divide-y divide-line">
                {referees.map((referee) => (
                  <li key={referee.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p><strong>{referee.full_name}</strong> <span className="text-muted">({referee.relationship})</span></p>
                      <Badge tone={referee.recommendation ? "good" : "attention"}>{referee.recommendation ? "Received" : "Waiting"}</Badge>
                    </div>
                    <p className="break-words text-muted">{referee.email}, {referee.phone}</p>
                    {referee.recommendation && <p className="mt-3 whitespace-pre-wrap border-l-4 border-gold pl-4">{referee.recommendation}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Answers"><Answers steps={steps} /></Panel>
        </div>
      </div>
    </div>
  );
}

/** Finance staff see who the applicant is and the fee, not their personal answers. */
function FeeReview({ applicationId }: { applicationId: string }) {
  const { db } = useSession();
  const { data: application, loading, reload } = useQuery(useCallback(
    () => db.from("applications").select("*,campuses(name),programmes(name),study_calendars(name),admission_cycles(label),user_profiles(display_name,email,phone)").eq("id", applicationId).single(),
    [db, applicationId]));
  if (loading) return <Loading label="Opening application…" />;
  if (!application) return <CannotOpen />;
  return (
    <div className="max-w-xl space-y-6">
      <BackLink />
      <ReviewHeader application={application} />
      <Panel title="Application fee"><FeePanel application={application} onDone={reload} /></Panel>
    </div>
  );
}

function ReviewHeader({ application }: { application: Review["application"] }) {
  const person = application.user_profiles;
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-4xl">{person?.display_name || "Applicant"}</h1>
        <p className="mt-1 text-lg text-muted">{application.programmes?.name ?? "No programme chosen"}, {application.campuses?.name ?? "no campus chosen"}{application.study_calendars && `, ${application.study_calendars.name}`}</p>
        <p className="mt-1 break-words text-muted">{application.application_number}, {application.admission_cycles?.label}. Submitted: {formatDate(application.submitted_at, "not yet")}.</p>
        <p className="break-words text-muted">{[person?.email, person?.phone].filter(Boolean).join(", ")}</p>
      </div>
      <StatusBadge status={application.status} />
    </header>
  );
}

function CannotOpen() {
  return (
    <div className="space-y-4">
      <Notice tone="error"><p>This application could not be opened. Check your connection and reload the page.</p></Notice>
      <BackLink />
    </div>
  );
}

function BackLink() {
  return <Link href="/admin/applications" className="no-print text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft aria-hidden="true" className="size-5" />All applications</Link>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="card p-5 sm:p-6"><h2 className="mb-4 text-2xl">{title}</h2>{children}</section>;
}

/* Shown in the header or in their own panel, so they are left out of the answers. */
const shownElsewhere: StepKey[] = ["pick_course", "referees", "credential_uploads", "medical_clearance", "payment", "entrance_exam"];

function Answers({ steps }: { steps: Review["steps"] }) {
  const answered = applicationSteps.filter(({ key }) => !shownElsewhere.includes(key))
    .flatMap(({ key, label }) => {
      const step = steps.find((item) => item.step_key === key);
      return step ? [{ key, label, step }] : [];
    });
  if (answered.length === 0) return <p className="text-muted">No answers yet.</p>;
  return (
    <div className="divide-y divide-line">
      {answered.map(({ key, label, step }) => (
        <details key={key} open className="py-2">
          <summary className="min-h-11 py-2 font-bold">{label}{step.status !== "complete" && <span className="font-normal text-muted"> (draft)</span>}</summary>
          <AnswerValue value={step.data} />
        </details>
      ))}
    </div>
  );
}

/** Fields the form does not ask for, such as the signing time, come last. */
const position = (name: string) => (answerOrder.includes(name) ? answerOrder.indexOf(name) : answerOrder.length);

/** Draws stored answers of any shape: a value, a list, or named fields. */
function AnswerValue({ value }: { value: Json | undefined }) {
  if (value === null || value === undefined || value === "") return <span className="text-muted">Not answered</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (Array.isArray(value)) {
    return value.every((item) => typeof item !== "object")
      ? <span>{value.join(", ") || "None"}</span>
      : <ol className="space-y-3">{value.map((item, index) => <li key={index} className="rounded-control bg-wash p-3"><AnswerValue value={item} /></li>)}</ol>;
  }
  if (typeof value === "object") {
    return (
      <dl className="grid gap-x-8 gap-y-3 pb-3 sm:grid-cols-2">
        {Object.entries(value).sort(([a], [b]) => position(a) - position(b)).map(([name, item]) => (
          <div key={name} className={typeof item === "string" && item.length > 80 ? "sm:col-span-2" : ""}>
            <dt className="text-muted">{humanize(name)}</dt>
            <dd className="whitespace-pre-wrap break-words"><AnswerValue value={item} /></dd>
          </div>
        ))}
      </dl>
    );
  }
  const text = String(value);
  return <span>{/^\d{4}-\d{2}-\d{2}/.test(text) ? formatDate(text) : text}</span>;
}
