import type { ReactNode } from "react";
import type { RosterRow } from "@/lib/data/types";

type Column = { label: string; valueOf: (student: RosterRow) => ReactNode };

/** One row per student. On phones each row becomes a block with its labels. */
export function ClassTable({ roster, columns }: { roster: RosterRow[]; columns: Column[] }) {
  const cell = "flex justify-between gap-4 py-1 tabular-nums before:text-muted before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:content-none";
  return (
    <div className="card md:overflow-x-auto">
      <table className="block w-full text-left md:table">
        <thead className="hidden border-b border-line text-muted md:table-header-group">
          <tr>{["Student", ...columns.map(({ label }) => label)].map((label, index) => <th key={index} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}</tr>
        </thead>
        <tbody className="block divide-y divide-line md:table-row-group">
          {roster.map((student) => (
            <tr key={student.student_id} className="block p-4 md:table-row md:p-0">
              <th scope="row" className="block pb-1 font-semibold md:table-cell md:px-4 md:py-3">
                {student.display_name}<span className="block font-normal text-muted">{student.matricule}</span>
              </th>
              {columns.map(({ label, valueOf }, index) => <td key={index} data-label={label} className={cell}>{valueOf(student)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyClass() {
  return <p className="card p-8 text-center text-muted">No students are in this class yet. The office adds them.</p>;
}

/** The total mark so far. Empty before the first score. */
export function markOf(student: RosterRow): string {
  return student.mark === null ? "No marks yet" : String(Number(student.mark));
}
