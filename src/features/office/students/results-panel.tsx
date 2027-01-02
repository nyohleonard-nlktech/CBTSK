"use client";

import { Printer } from "lucide-react";
import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { seminary } from "@/content/site";
import { Loading, useSession } from "@/features/session/session";
import type { CourseResult, StudentProfile } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatTerm } from "@/lib/format";
import { averagesOf, groupBySemester, type Averages } from "@/lib/results";
import { StackedTable } from "./stacked-table";

/** Published results by semester, with a version for paper. */
export function ResultsPanel({ student }: { student: StudentProfile }) {
  const { db } = useSession();
  const results = useQuery(useCallback(() => db.rpc("student_results", { p_student_id: student.id }, { get: true }), [db, student.id]));
  if (results.loading) return <Loading />;
  if (!results.data) return <Notice tone="error"><p>The results could not be loaded. Reload the page to try again.</p></Notice>;
  if (results.data.length === 0) return <p className="text-muted">No results are published for this student yet.</p>;

  return (
    <div className="space-y-6">
      <div className="hidden print:block">
        <p>{seminary.name}</p>
        <p className="font-display text-2xl">{student.display_name}</p>
        <p>Matricule {student.matricule}</p>
        <p>{student.programme}, {student.campus}</p>
      </div>
      <Button tone="secondary" className="no-print" onClick={() => window.print()}><Printer aria-hidden="true" className="size-5" />Print results</Button>
      {groupBySemester(results.data).map((semester) => (
        <section key={semester.key} className="break-inside-avoid">
          <h3 className="text-lg">{semester.academicYear}, {formatTerm(semester.term)}</h3>
          <CourseTable label={`Results of ${semester.academicYear}, ${formatTerm(semester.term)}`} courses={semester.courses} />
          <p className="border-t border-line pt-3 font-semibold">{describeAverages(semester.averages)}</p>
        </section>
      ))}
      <p className="border-t border-line-strong pt-4 text-lg font-semibold">All semesters: {describeAverages(averagesOf(results.data))}</p>
    </div>
  );
}

function CourseTable({ label, courses }: { label: string; courses: CourseResult[] }) {
  // Letters exist only after the registrar adds a grading scale.
  const hasGrades = courses.some((course) => course.letter !== null);
  return (
    <StackedTable
      label={label} rows={courses} keyOf={(course) => course.offering_id}
      columns={[
        { title: "Course", show: (course) => <><span className="font-semibold">{course.course_title}</span><span className="block text-muted">{course.course_code}</span></> },
        { title: "Credits", show: (course) => course.credits === null ? "Not set" : Number(course.credits) },
        { title: "Mark out of 100", show: (course) => Number(course.mark) },
        ...(hasGrades ? [{ title: "Grade", show: describeGrade }] : []),
      ]}
    />
  );
}

function describeGrade({ letter, passed }: CourseResult): string {
  if (letter === null) return "No grade";
  return `${letter}, ${passed ? "passed" : "not passed"}`;
}

function describeAverages({ mark, points }: Averages): string {
  if (mark === null) return "No average";
  return `Average ${mark.toFixed(2)} out of 100${points === null ? "" : `, grade point average ${points.toFixed(2)}`}`;
}
