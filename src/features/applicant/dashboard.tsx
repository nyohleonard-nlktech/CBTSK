"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Notice, type NoticeTone } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { useSession } from "@/features/session/session";
import { formatDate } from "@/lib/format";
import { databaseMessage } from "@/lib/data/client";
import type { ApplicationStatus } from "@/lib/data/types";
import { useApplication } from "./application-context";
import { DailyVerse } from "./daily-verse";
import { LetterNotice } from "./my-letter";
import { StepMark } from "./portal-shell";
import { applicationSteps, findStep, nextIncompleteStep, stepGroups, stepPath } from "./steps";

export function Dashboard() {
  const { application, profile, editable } = useApplication();
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Welcome, {profile.first_name}</h1>
        <StatusBadge status={application.status} />
      </div>
      {editable ? <DraftOverview /> : <SubmittedOverview />}
      <LetterNotice />
      <NewIntake />
      <ApplicationFacts />
      <SectionOverview />
      <DailyVerse />
      <div className="no-print flex flex-wrap gap-3">
        <Button tone="secondary" onClick={() => window.print()}>Print this page</Button>
        <ButtonLink tone="secondary" href="/apply/quotes">Saved verses</ButtonLink>
      </div>
    </div>
  );
}

/** Before submission there is always exactly one clear next action. */
function DraftOverview() {
  const { application, blockers, isComplete } = useApplication();
  const applicantSteps = applicationSteps.filter(({ key }) => key !== "entrance_exam");
  const done = applicantSteps.filter(({ key }) => isComplete(key)).length;
  const next = nextIncompleteStep(null, isComplete);
  const ready = blockers.length === 0;

  return (
    <>
      {application.status === "awaiting_information" && (
        <Notice tone="warning" title="The seminary returned your application">
          <p>{application.status_note}</p>
          <p>Make the change, then submit again.</p>
        </Notice>
      )}
      <section aria-labelledby="next-title" className="on-crest rounded-card bg-crest-deep p-6 text-white sm:p-8">
        <h2 id="next-title" className="text-2xl sm:text-3xl">
          {ready ? "Your application is ready to submit" : next ? `Next: ${findStep(next)?.label}` : "Almost there"}
        </h2>
        <p className="mt-2 text-white/90">{done} of {applicantSteps.length} sections complete</p>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
          <div className="h-full bg-gold" style={{ width: `${(done / applicantSteps.length) * 100}%` }} />
        </div>
        <div className="mt-6">
          {ready ? <SubmitApplication /> : next ? (
            <ButtonLink tone="gold" href={stepPath(next)}>{done ? "Continue" : "Start"}</ButtonLink>
          ) : (
            <ul className="list-disc space-y-1 pl-5">{blockers.map((blocker) => <li key={blocker.message}>{blocker.message}</li>)}</ul>
          )}
        </div>
      </section>
    </>
  );
}

function SubmitApplication() {
  const { db } = useSession();
  const { application, refresh } = useApplication();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit() {
    setBusy(true);
    const { error } = await db.rpc("submit_application", { p_application_id: application.id });
    if (error) {
      setProblem(databaseMessage(error, "Your application could not be submitted. Check your connection and try again."));
      setBusy(false);
      return;
    }
    await refresh();
  }

  return (
    <>
      <Button tone="gold" onClick={() => setConfirming(true)}>Submit application</Button>
      {confirming && (
        <Modal title="Submit your application?" onClose={() => setConfirming(false)}>
          <p>You will not be able to change your answers afterwards unless the seminary returns the application to you.</p>
          {problem && <div className="mt-4"><Notice tone="error"><p>{problem}</p></Notice></div>}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button busyLabel={busy && "Submitting…"} onClick={submit}>Submit application</Button>
            <Button tone="secondary" disabled={busy} onClick={() => setConfirming(false)}>Keep editing</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

const statusExplanations: Record<Exclude<ApplicationStatus, "draft" | "awaiting_information">, { tone: NoticeTone; title: string; text: string }> = {
  submitted: { tone: "success", title: "We have your application", text: "The admissions office will review it. You will see every change here and get an email." },
  under_review: { tone: "info", title: "Your application is being reviewed", text: "There is nothing you need to do now." },
  admitted: { tone: "success", title: "You have been admitted", text: "Congratulations. The admissions office will tell you how to register." },
  waitlisted: { tone: "info", title: "You are on the waiting list", text: "We will update this page if a place opens." },
  enrolled: { tone: "success", title: "You are a CBTS student", text: "Your matricule is below. Your student account has your timetable, results and school fees." },
  rejected: { tone: "warning", title: "You were not admitted this time", text: "Contact the admissions office if you have questions about this decision." },
};

function SubmittedOverview() {
  const { application } = useApplication();
  if (application.status === "draft" || application.status === "awaiting_information") return null;
  const { tone, title, text } = statusExplanations[application.status];
  return (
    <Notice tone={tone} title={title}>
      <p>{text}</p>
      {application.status_note && <p><strong>Message from the seminary:</strong> {application.status_note}</p>}
      {application.status === "enrolled" && <ButtonLink href="/student" className="mt-2">Open your student account</ButtonLink>}
    </Notice>
  );
}

/** Someone who applied for an earlier intake can apply again when a new one opens. */
function NewIntake() {
  const { application, openIntake, startNew } = useApplication();
  const [busy, setBusy] = useState(false);
  if (!openIntake || openIntake.id === application.cycle_id || application.status === "enrolled") return null;

  async function start() {
    setBusy(true);
    await startNew();
    setBusy(false);
  }
  return (
    <Notice title={`${openIntake.label} is open`}>
      <p>This page shows your application for {application.admission_cycles?.label}. You can start a new one.</p>
      <Button className="mt-2" busyLabel={busy && "Starting…"} onClick={start}>Start a new application</Button>
    </Notice>
  );
}

function ApplicationFacts() {
  const { application, matricule } = useApplication();
  const intake = application.admission_cycles;
  const number = matricule ?? application.application_number;
  const facts = [
    ["Programme", application.programmes?.name ?? "Not chosen yet"],
    ["Campus", application.campuses?.name ?? "Not chosen yet"],
    application.submitted_at || !intake?.application_deadline
      ? ["Submitted", formatDate(application.submitted_at, "Not yet")]
      : ["Submit before", formatDate(intake.application_deadline)],
  ];
  return (
    <dl className="card grid gap-6 p-6 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1.1fr_1fr]">
      <div>
        <dt className="text-muted">{matricule ? "Matricule" : "Application number"}</dt>
        <dd className="flex items-center gap-1 whitespace-nowrap text-lg font-semibold">{number}<CopyButton value={number} /></dd>
      </div>
      {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-semibold">{value}</dd></div>)}
    </dl>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false));
  return (
    <button type="button" aria-label={copied ? "Number copied" : "Copy number"} onClick={copy} className="no-print -my-2 grid size-11 place-items-center rounded-control text-crest hover:bg-crest-tint">
      {copied ? <Check aria-hidden="true" className="size-5" /> : <Copy aria-hidden="true" className="size-5" />}
    </button>
  );
}

/** Every section with its state, and what the database still finds missing in it. */
function SectionOverview() {
  const { problemsIn, isComplete, editable } = useApplication();
  return (
    <section aria-labelledby="sections-title">
      <h2 id="sections-title" className="mb-4 text-2xl">Your sections</h2>
      <div className="card divide-y divide-line">
        {stepGroups.map((group) => (
          <div key={group.title} className="grid gap-x-6 p-3 sm:grid-cols-[11rem_1fr] sm:p-5">
            <h3 className="px-2 py-2 font-sans font-bold">{group.title}</h3>
            <ul>
              {group.steps.map((key) => {
                const complete = isComplete(key);
                // A finished section can still wait for something, such as a referee's reply.
                const waiting = editable && complete ? problemsIn(key) : [];
                return (
                  <li key={key}>
                    <Link href={stepPath(key)} className="flex min-h-12 items-center gap-3 rounded-control px-2 py-2 hover:bg-crest-tint">
                      <StepMark complete={complete && waiting.length === 0} />
                      <span className="min-w-0">
                        <span className="font-semibold">{findStep(key)?.label}</span>
                        {waiting.map((message) => <span key={message} className="block text-gold-ink">{message}</span>)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
