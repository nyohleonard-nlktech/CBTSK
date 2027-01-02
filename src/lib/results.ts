import type { CourseResult } from "./data/types";

export type SemesterResults = { key: string; academicYear: string; term: string; courses: CourseResult[]; averages: Averages };
export type Averages = {
  /** Out of 100, weighted by credits. Courses without credits count as one credit. */
  mark: number | null;
  /** Grade point average, only when the seminary has a grading scale. */
  points: number | null;
  credits: number;
};

export function averagesOf(courses: CourseResult[]): Averages {
  const weightOf = (course: CourseResult) => Number(course.credits ?? 1);
  const credits = courses.reduce((sum, course) => sum + weightOf(course), 0);
  if (credits === 0) return { mark: null, points: null, credits: 0 };
  const average = (read: (course: CourseResult) => number) => courses.reduce((sum, course) => sum + read(course) * weightOf(course), 0) / credits;
  const hasScale = courses.every((course) => course.points !== null);
  return { mark: average((course) => Number(course.mark)), points: hasScale ? average((course) => Number(course.points)) : null, credits };
}

/** Keeps the order of the database: newest year first, then semester. */
export function groupBySemester(results: CourseResult[]): SemesterResults[] {
  const groups = new Map<string, CourseResult[]>();
  for (const result of results) {
    const key = `${result.academic_year} ${result.term}`;
    groups.set(key, [...(groups.get(key) ?? []), result]);
  }
  return [...groups].map(([key, courses]) => ({ key, academicYear: courses[0].academic_year, term: courses[0].term, courses, averages: averagesOf(courses) }));
}

/** A transcript is read from the first year to the last. Semesters keep their order inside each year. */
export function oldestYearFirst(semesters: SemesterResults[]): SemesterResults[] {
  const years = [...new Set(semesters.map((semester) => semester.academicYear))].reverse();
  return years.flatMap((year) => semesters.filter((semester) => semester.academicYear === year));
}
