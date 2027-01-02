"use client";

import Link from "next/link";
import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/status-badge";
import { Loading, useSession } from "@/features/session/session";
import { formatTerm } from "@/lib/format";
import type { ClassSummary, StudentAttendance } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { useStudent } from "./student-shell";

type Semester = { key: string; title: string; classes: ClassSummary[] };

/** Keeps the order of the database: newest year first, then semester. */
function bySemester(classes: ClassSummary[]): Semester[] {
  const semesters = new Map<string, Semester>();
  for (const item of classes) {
    const key = `${item.academic_year_id}-${item.term}`;
    const semester = semesters.get(key) ?? { key, title: `${item.academic_year}, ${formatTerm(item.term)}`, classes: [] };
    semester.classes.push(item);
    semesters.set(key, semester);
  }
  return [...semesters.values()];
}

export function CoursesPage() {
  const { db } = useSession();
  const { student } = useStudent();
  const classes = useQuery(useCallback(() => db.rpc("list_classes", { p_view: "attending" }, { get: true }), [db]));
  const attendance = useQuery(useCallback(() => db.rpc("student_attendance", { p_student_id: student.id }, { get: true }), [db, student.id]));

  return (
    <div className="space-y-6">
      <h1 className="text-4xl">Courses</h1>
      {attendance.failed && <Notice tone="error"><p>Your attendance could not be loaded. Reload the page to try again.</p></Notice>}
      {classes.loading || attendance.loading ? <Loading /> : !classes.data ? <Notice tone="error"><p>Your courses could not be loaded. Reload the page to try again.</p></Notice>
        : classes.data.length === 0 ? <p className="card p-8 text-center text-muted">You are not in any class yet. Your courses appear here when the Registrar adds you.</p>
          : bySemester(classes.data).map(({ key, title, classes: courses }) => (
            <section key={key} aria-labelledby={`semester-${key}`} className="space-y-4">
              <h2 id={`semester-${key}`} className="text-2xl">{title}</h2>
              <ul className="card divide-y divide-line">
                {courses.map((course) => <Course key={course.id} course={course} attendance={attendance.data?.find((row) => row.offering_id === course.id)} />)}
              </ul>
            </section>
          ))}
    </div>
  );
}

function Course({ course, attendance }: { course: ClassSummary; attendance?: StudentAttendance }) {
  const published = course.results_status === "published";
  return (
    <li className="space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-xl">{course.course_code} {course.course_title}</h3>
          <p className="text-muted">{course.lecturers ?? "Lecturer not set"}{course.credits !== null && `. Credits: ${Number(course.credits)}`}</p>
        </div>
        <div>
          <Badge tone={published ? "good" : "neutral"}>{published ? "Results published" : "Results not published yet"}</Badge>
          {published && <Link href="/student/results" className="text-link flex min-h-11 items-center" aria-label={`See your result in ${course.course_title}`}>See your result</Link>}
        </div>
      </div>
      {attendance && <Attendance attendance={attendance} registersTaken={Number(course.sessions_held)} />}
    </li>
  );
}

function Attendance({ attendance, registersTaken }: { attendance: StudentAttendance; registersTaken: number }) {
  if (registersTaken === 0) return <p className="text-muted">No attendance taken yet.</p>;
  const counts = [
    ["Present", attendance.present], ["Late", attendance.late], ["Absent", attendance.absent], ["Excused", attendance.excused], ["Registers taken", registersTaken],
  ];
  return (
    <dl aria-label="Your attendance" className="flex flex-wrap gap-x-8 gap-y-2">
      {counts.map(([label, count]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{count}</dd></div>)}
    </dl>
  );
}
