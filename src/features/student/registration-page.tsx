"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { databaseMessage } from "@/lib/data/client";
import type { RegistrationClass, RegistrationTerm } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate, formatTerm } from "@/lib/format";

/** Where a student chooses courses for a semester, within the credit limits that the seminary sets. */
export function StudentRegistrationPage() {
  const { db } = useSession();
  const terms = useQuery(useCallback(() => db.rpc("my_registration_terms", undefined, { get: true }), [db]));
  const [message, setMessage] = useState("");

  const shown = terms.data?.filter((term) => term.is_open || term.status || term.registration_opens_on) ?? [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Course registration</h1>
        <p className="mt-2 text-lg text-muted">Choose your courses for the semester, then send them to the Registrar.</p>
      </div>
      {message && <Notice tone="success"><p>{message}</p></Notice>}
      {terms.loading ? <Loading /> : !terms.data ? <Notice tone="error"><p>Registration could not be loaded. Reload the page to try again.</p></Notice>
        : shown.length === 0 ? <p className="card p-8 text-center text-muted">There is no registration for your study period now. The dates will show here.</p>
          : shown.map((term) => (
            // A new key starts the form fresh with what was just saved.
            <TermCard key={`${term.term_id}${term.submitted_at}`} term={term} onSent={async (text) => { setMessage(text); await terms.reload(); }} />
          ))}
    </div>
  );
}

type TermCardProps = { term: RegistrationTerm; onSent: (message: string) => Promise<void> };

function TermCard({ term, onSent }: TermCardProps) {
  const name = `${formatTerm(term.term)}, ${term.academic_year}`;
  return (
    <section aria-label={name} className="card space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-2xl">{name}</h2>
        <p className="text-muted">Registration: {formatDate(term.registration_opens_on)} to {formatDate(term.registration_closes_on)}</p>
      </div>
      {term.status === "submitted" && <Notice title="Your registration is with the Registrar"><p>{term.is_open ? "You can still change it and send it again." : "You will get an email when it is decided."}</p></Notice>}
      {term.status === "approved" && <Notice tone="success" title="Your registration is approved"><p>{term.is_open ? "To add or drop a course, change your choice and send it again." : "Your courses are on the Courses page."}</p></Notice>}
      {term.status === "returned" && <Notice tone="warning" title="The Registrar returned your registration"><p className="whitespace-pre-wrap">{term.note}</p></Notice>}
      {!term.is_open && !term.status && <p>Registration is not open now.</p>}
      {(term.is_open || term.status) && <CourseChoice term={term} onSent={onSent} />}
    </section>
  );
}

const creditsOf = (rows: RegistrationClass[]) => rows.reduce((sum, row) => sum + Number(row.credits ?? 0), 0);

function CourseChoice({ term, onSent }: TermCardProps) {
  const { db } = useSession();
  const classes = useQuery(useCallback(() => db.rpc("registration_classes", { p_term_id: term.term_id }, { get: true }), [db, term.term_id]));
  // Null until the student ticks or clears a box.
  const [changed, setChanged] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  if (classes.loading) return <Loading />;
  if (!classes.data) return <Notice tone="error"><p>The courses could not be loaded. Reload the page to try again.</p></Notice>;
  const rows = classes.data;
  if (rows.length === 0) return <p className="text-muted">No courses are planned for your programme yet. Come back later, or ask the Registrar.</p>;
  if (!term.is_open) {
    return <ul className="list-disc pl-5">{rows.filter((row) => row.selected).map((row) => <li key={row.offering_id}>{row.course_code} {row.course_title}</li>)}</ul>;
  }

  const chosen = changed ?? rows.filter((row) => row.selected).map((row) => row.offering_id);
  const total = creditsOf(rows.filter((row) => chosen.includes(row.offering_id)));
  const [least, most] = [Number(term.min_credits ?? 0), Number(term.max_credits)];
  const limitProblem = total > most ? `That is ${Number((total - most).toFixed(1))} too many. Remove a course.` : total < least ? `Choose at least ${least} credits.` : "";
  const toggle = (id: string) => { setProblem(""); setChanged(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]); };

  async function send() {
    setBusy(true);
    const { data, error } = await db.rpc("submit_registration", { p_term_id: term.term_id, p_offering_ids: chosen });
    if (error) setProblem(databaseMessage(error, "Your registration was not sent. Check your connection and try again."));
    else await onSent(data === "approved" ? "Your registration is approved." : "Your registration was sent to the Registrar.");
    setBusy(false);
  }

  const studyYears = [...new Set(rows.map((row) => row.study_year))];
  return (
    <div className="space-y-5">
      {studyYears.map((year) => (
        <fieldset key={year}>
          <legend className="font-semibold">Year {year} courses</legend>
          <div className="mt-1 divide-y divide-line border-y border-line">
            {rows.filter((row) => row.study_year === year).map((row) => (
              <CheckboxField
                key={row.offering_id} checked={chosen.includes(row.offering_id)} disabled={row.locked || busy} onChange={() => toggle(row.offering_id)}
                label={(
                  <>
                    <strong>{row.course_code} {row.course_title}</strong>{row.section !== "A" && `, group ${row.section}`}
                    <span className="block">{row.credits === null ? "Credits not set" : `${Number(row.credits)} ${Number(row.credits) === 1 ? "credit" : "credits"}`}{row.lecturers && `. ${row.lecturers}`}</span>
                    {row.lesson_times && <span className="block text-muted">{row.lesson_times}</span>}
                    {row.passed_before && <span className="block text-gold-ink">You have already passed this course.</span>}
                    {row.locked && <span className="block text-muted">The results are already sent, so this course stays.</span>}
                  </>
                )}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <div className="sticky bottom-0 -mx-5 space-y-3 border-t border-line bg-white px-5 py-4 sm:-mx-6 sm:px-6">
        <p role="status"><strong className="text-xl">{Number(total.toFixed(1))} credits</strong> <span className="text-muted">{least > 0 ? `from ${least} to ${most} allowed` : `at most ${most} allowed`}</span>{limitProblem && <span className="block font-semibold text-danger">{limitProblem}</span>}</p>
        {problem && <Notice tone="error"><p>{problem}</p></Notice>}
        <Button busyLabel={busy && "Sending…"} disabled={chosen.length === 0 || limitProblem !== ""} onClick={() => void send()}>{term.status ? "Send changes" : "Send registration"}</Button>
      </div>
    </div>
  );
}
