import { ClassTable, EmptyClass, markOf } from "./class-table";
import type { ClassTabProps } from "./class-workspace";

export function StudentsTab({ summary, roster }: ClassTabProps) {
  if (roster.length === 0) return <EmptyClass />;
  const lessons = Number(summary.sessions_held);
  return (
    <ClassTable
      roster={roster}
      columns={[
        { label: "Lessons attended", valueOf: (student) => (lessons === 0 ? "No attendance yet" : `${student.attended} of ${lessons}`) },
        { label: "Mark so far, out of 100", valueOf: markOf },
      ]}
    />
  );
}
