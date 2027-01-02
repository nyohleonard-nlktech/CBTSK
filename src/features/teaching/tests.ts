import type { AssessmentRow, RosterRow, ScoreRow } from "@/lib/data/types";

/** A test or exam of a class, with the scores entered for it. */
export type Test = AssessmentRow & { grades: Pick<ScoreRow, "student_id" | "score">[] };

/** The saved score of a student in a test, or null. */
export function scoreOf(test: Test, student: RosterRow): number | null {
  const grade = test.grades.find(({ student_id }) => student_id === student.student_id);
  return grade ? Number(grade.score) : null;
}
