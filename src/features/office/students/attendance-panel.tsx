"use client";

import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";
import { formatTerm } from "@/lib/format";
import { StackedTable } from "./stacked-table";

/** How often the student came to each class. */
export function AttendancePanel({ studentId }: { studentId: string }) {
  const { db } = useSession();
  const attendance = useQuery(useCallback(() => db.rpc("student_attendance", { p_student_id: studentId }, { get: true }), [db, studentId]));
  if (attendance.loading) return <Loading />;
  if (!attendance.data) return <Notice tone="error"><p>The attendance could not be loaded. Reload the page to try again.</p></Notice>;
  if (attendance.data.length === 0) return <p className="text-muted">This student is not in a class yet.</p>;
  return (
    <StackedTable
      label="Lessons by class" rows={attendance.data} keyOf={(row) => row.offering_id}
      columns={[
        {
          title: "Class",
          show: (row) => <><span className="font-semibold">{row.course_code} {row.course_title}</span><span className="block text-muted">{row.academic_year}, {formatTerm(row.term)}</span></>,
        },
        { title: "Present", show: (row) => row.present },
        { title: "Late", show: (row) => row.late },
        { title: "Absent", show: (row) => row.absent },
        { title: "Excused", show: (row) => row.excused },
      ]}
    />
  );
}
