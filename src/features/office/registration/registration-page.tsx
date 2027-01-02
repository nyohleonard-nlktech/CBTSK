"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Badge, type BadgeTone } from "@/components/ui/status-badge";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { databaseMessage, type DataClient } from "@/lib/data/client";
import type { RegistrationRow, RegistrationStatus } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate, formatTerm } from "@/lib/format";
import { cameroonDate } from "@/lib/week";

const states: Record<RegistrationStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "Waiting", tone: "attention" }, approved: { label: "Approved", tone: "good" }, returned: { label: "Returned", tone: "neutral" },
};

async function loadTerms(db: DataClient) {
  const [years, terms] = await Promise.all([
    db.from("academic_years").select("id,label,status").order("code", { ascending: false }),
    db.from("academic_terms").select("*").order("term"),
  ]);
  if (!years.data || !terms.data) return { data: null, error: years.error ?? terms.error };
  const all = terms.data;
  return { error: null, data: years.data.flatMap((year) => all.filter((term) => term.academic_year_id === year.id).map((term) => ({ ...term, label: `${year.label}, ${formatTerm(term.term)}`, current: year.status === "active" }))) };
}

/** What students want to study in one semester. The office approves it or sends it back. */
export function RegistrationPage() {
  const { db } = useSession();
  const terms = useQuery(useCallback(() => loadTerms(db), [db]));
  const [chosen, setChosen] = useState("");
  if (terms.loading) return <Loading />;
  if (!terms.data) return <Notice tone="error"><p>The semesters could not be loaded. Reload the page to try again.</p></Notice>;

  const today = cameroonDate(new Date());
  const isOpen = (term: (typeof terms.data)[number]) => Boolean(term.registration_opens_on && term.registration_closes_on && term.registration_opens_on <= today && today <= term.registration_closes_on);
  const term = terms.data.find(({ id }) => id === chosen) ?? terms.data.find(isOpen) ?? terms.data.find(({ current }) => current) ?? terms.data[0];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Course registration</h1>
        <p className="mt-2 max-w-prose text-lg text-muted">Students choose their courses. When you approve a list, the student is added to those classes and removed from the others of the same semester.</p>
      </div>
      {!term ? (
        <div className="card p-8 text-center">
          <p className="font-display text-2xl">Add a semester first</p>
          <p className="mt-2 text-muted">Registration dates and credit limits belong to a semester.</p>
          <ButtonLink href="/admin/academics" className="mt-4">Go to Academics</ButtonLink>
        </div>
      ) : (
        <>
          <SelectField label="Semester" fieldClassName="max-w-md" options={terms.data.map(({ id, label }) => ({ value: id, label }))} value={term.id} onChange={(event) => setChosen(event.target.value)} />
          <p>
            {isOpen(term) ? `Registration is open until ${formatDate(term.registration_closes_on)}.`
              : term.registration_opens_on ? `Registration is closed. It runs from ${formatDate(term.registration_opens_on)} to ${formatDate(term.registration_closes_on)}.` : "This semester has no registration dates, so students cannot register."}
            {" "}Students may take {term.min_credits === null ? "up to" : `${Number(term.min_credits)} to`} {Number(term.max_credits)} credits.
          </p>
          <RegistrationList key={term.id} termId={term.id} most={Number(term.max_credits)} />
        </>
      )}
    </div>
  );
}

type Decision = { row: RegistrationRow; approve: boolean };

function RegistrationList({ termId, most }: { termId: string; most: number }) {
  const { db } = useSession();
  const list = useQuery(useCallback(() => db.rpc("admin_list_registrations", { p_term_id: termId }, { get: true }), [db, termId]));
  const [filter, setFilter] = useState<RegistrationStatus | "">("submitted");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (list.loading) return <Loading />;
  if (!list.data) return <Notice tone="error"><p>The registrations could not be loaded. Reload the page to try again.</p></Notice>;
  const count = (status: RegistrationStatus) => list.data?.filter((row) => row.status === status).length ?? 0;
  const rows = list.data.filter((row) => !filter || row.status === filter);

  async function approveAll() {
    setBusy(true);
    const waiting = count("submitted");
    const { data: approved, error } = await db.rpc("admin_approve_registrations", { p_term_id: termId });
    setMessage(error ? { ok: false, text: databaseMessage(error, "Nothing was approved. Check your connection and try again.") }
      : { ok: approved === waiting, text: approved === waiting ? `${approved} approved.` : `${approved} of ${waiting} approved. The others are still waiting. Approve one by itself to see why.` });
    await list.reload();
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter by state" className="flex flex-wrap gap-2">
        {(["submitted", "approved", "returned", ""] as const).map((status) => (
          <button key={status || "all"} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)} className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-white px-3 font-semibold hover:border-crest aria-pressed:border-crest aria-pressed:bg-crest aria-pressed:text-white">
            {status ? states[status].label : "All"} <span className="font-normal">{status ? count(status) : list.data?.length}</span>
          </button>
        ))}
      </div>
      {message && <Notice tone={message.ok ? "success" : "warning"}><p>{message.text}</p></Notice>}
      {count("submitted") > 1 && <Button tone="secondary" busyLabel={busy && "Approving…"} onClick={() => void approveAll()}>Approve all {count("submitted")} that are waiting</Button>}
      {rows.length === 0 ? <p className="card p-8 text-center text-muted">{list.data.length === 0 ? "No student has registered for this semester yet." : "Nothing here."}</p> : (
        <ul className="card divide-y divide-line">
          {rows.map((row) => (
            <li key={row.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-sans text-lg font-bold"><Link href={`/admin/students?student=${row.student_id}`} className="text-link">{row.display_name}</Link></h2>
                  <p className="text-muted">{row.matricule}. {row.programme}, year {row.study_year}. Sent {formatDate(row.submitted_at)}.</p>
                </div>
                <Badge tone={states[row.status].tone}>{states[row.status].label}</Badge>
              </div>
              <ul className="list-disc pl-5">{row.courses.map((course) => <li key={course}>{course}</li>)}</ul>
              <p><strong>{Number(row.credits)}</strong> of at most {most} credits</p>
              {row.note && <p className="border-l-4 border-gold pl-3"><span className="block text-muted">Message to the student</span>{row.note}</p>}
              {row.status === "submitted" && (
                <div className="flex flex-wrap gap-3">
                  <Button aria-label={`Approve ${row.display_name}`} onClick={() => { setMessage(null); setDecision({ row, approve: true }); }}>Approve</Button>
                  <Button tone="secondary" aria-label={`Return to ${row.display_name}`} onClick={() => { setMessage(null); setDecision({ row, approve: false }); }}>Return to student</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {decision && (
        <Modal title={decision.approve ? "Approve this registration?" : "Return this registration?"} onClose={() => setDecision(null)}>
          <DecisionForm {...decision} onDone={async (text) => { setDecision(null); setMessage({ ok: true, text }); await list.reload(); }} />
        </Modal>
      )}
    </div>
  );
}

function DecisionForm({ row, approve, onDone }: Decision & { onDone: (message: string) => Promise<void> }) {
  const { db } = useSession();
  const [note, setNote] = useState("");
  return (
    <ActionForm
      action={() => db.rpc("admin_decide_registration", { p_registration_id: row.id, p_approve: approve, p_note: approve ? null : note.trim() })}
      onDone={() => onDone(approve ? `${row.display_name} is approved.` : `Returned to ${row.display_name}.`)}
      submitLabel={approve ? "Approve" : "Return to student"} disabled={!approve && !note.trim()}
    >
      {approve ? <p>{row.display_name} joins {row.courses.length} {row.courses.length === 1 ? "class" : "classes"}, {Number(row.credits)} credits in all, and gets an email.</p>
        : <TextAreaField label="What must change?" hint="The student gets it by email and sees it on the registration page." rows={4} value={note} onChange={(event) => setNote(event.target.value)} />}
    </ActionForm>
  );
}
