"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatTerm } from "@/lib/format";
import type { AssessmentRow, CourseResult, ScoreRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { averagesOf, groupBySemester, type Averages } from "@/lib/results";
import { useStudent } from "./student-shell";

/** At most two decimals, without zeros at the end: 14.5, not 14.50. */
const formatNumber = (value: number) => String(Number(Number(value).toFixed(2)));

export function ResultsPage() {
  const { db } = useSession();
  const { student } = useStudent();
  const results = useQuery(useCallback(() => db.rpc("student_results", { p_student_id: student.id }, { get: true }), [db, student.id]));

  return (
    <div className="space-y-6">
      <PrintHeader />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Results</h1>
        {Boolean(results.data?.length) && <Button tone="secondary" className="no-print" onClick={() => window.print()}>Print results</Button>}
      </div>
      {results.loading ? <Loading /> : !results.data ? <Notice tone="error"><p>Your results could not be loaded. Reload the page to try again.</p></Notice>
        : results.data.length === 0 ? <p className="card p-8 text-center text-muted">No results yet. They appear here when the Registrar publishes them.</p>
          : <PublishedResults results={results.data} />}
    </div>
  );
}

/** Only on paper. It says whose results these are, and what the page is not. */
function PrintHeader() {
  const { student } = useStudent();
  return (
    <div className="hidden border-b border-line pb-4 print:block">
      <p className="font-display text-2xl">{student.display_name}</p>
      <p>Matricule: {student.matricule}</p>
      <p>Programme: {student.programme}</p>
      <p>Printed from the student account. Not an official transcript.</p>
    </div>
  );
}

function PublishedResults({ results }: { results: CourseResult[] }) {
  const { db } = useSession();
  const { student } = useStudent();
  // Loaded with the page, not on opening, so that they are also there on paper.
  const tests = useQuery(useCallback(
    () => db.from("assessment_components").select("*").in("offering_id", results.map((result) => result.offering_id)).order("name"), [db, results]));
  const scores = useQuery(useCallback(() => db.from("grades").select("id,assessment_id,student_id,score").eq("student_id", student.id), [db, student.id]));

  return (
    <>
      <section aria-labelledby="overall-title" className="card space-y-3 p-5 sm:p-6">
        <h2 id="overall-title" className="text-2xl">All semesters</h2>
        <AverageFacts averages={averagesOf(results)} />
        <p className="text-muted">A course with more credits counts more in an average. A course without credits counts as one credit.</p>
      </section>
      {(tests.failed || scores.failed) && <Notice tone="error"><p>Your separate test marks could not be loaded. Reload the page to try again.</p></Notice>}
      {groupBySemester(results).map(({ key, academicYear, term, courses, averages }) => (
        <section key={key} aria-label={`${academicYear}, ${formatTerm(term)}`} className="card">
          <div className="space-y-3 border-b border-line bg-crest-tint p-5">
            <h2 className="text-2xl">{academicYear}, {formatTerm(term)}</h2>
            <AverageFacts averages={averages} />
          </div>
          <ul className="divide-y divide-line">
            {courses.map((course) => (
              <CourseMarks key={course.offering_id} course={course} tests={tests.data?.filter((test) => test.offering_id === course.offering_id)} scores={scores.data} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

type Fact = { label: string; value: string };

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2">
      {facts.map(({ label, value }) => <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-semibold tabular-nums">{value}</dd></div>)}
    </dl>
  );
}

function AverageFacts({ averages }: { averages: Averages }) {
  const facts: Fact[] = [];
  if (averages.mark !== null) facts.push({ label: "Average out of 100", value: formatNumber(averages.mark) });
  if (averages.points !== null) facts.push({ label: "Average points", value: formatNumber(averages.points) });
  return <Facts facts={facts} />;
}

function CourseMarks({ course, tests, scores }: { course: CourseResult; tests?: AssessmentRow[]; scores: ScoreRow[] | null }) {
  const facts: Fact[] = [{ label: "Mark out of 100", value: formatNumber(course.mark) }];
  if (course.letter !== null) facts.push({ label: "Grade", value: course.letter });
  if (course.points !== null) facts.push({ label: "Points", value: formatNumber(course.points) });
  if (course.credits !== null) facts.push({ label: "Credits", value: formatNumber(course.credits) });

  return (
    <li className="space-y-3 p-5 break-inside-avoid">
      <h3 className="text-xl">{course.course_code} {course.course_title}</h3>
      <Facts facts={facts} />
      {tests && tests.length > 0 && scores && (
        <details>
          <summary className="min-h-11 py-2 font-semibold text-crest">Test marks<span className="sr-only"> for {course.course_title}</span></summary>
          <ul className="space-y-2 border-l-4 border-line pl-4">
            {tests.map((test) => {
              const score = scores.find((row) => row.assessment_id === test.id);
              return (
                <li key={test.id}>
                  <span className="font-semibold">{test.name}:</span> {score ? `${formatNumber(score.score)} out of ${formatNumber(test.max_score)}` : "No mark"}
                  <span className="block text-muted">Counts for {formatNumber(test.weight)}% of the course mark</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </li>
  );
}
