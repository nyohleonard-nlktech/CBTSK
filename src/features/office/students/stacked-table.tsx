import type { ReactNode } from "react";

type Column<Row> = { title: string; show: (row: Row) => ReactNode };
type StackedTableProps<Row> = {
  /** Says what the table holds, for screen readers. */
  label: string;
  /** The first column is the heading of its row. */
  columns: Column<Row>[];
  rows: Row[];
  keyOf: (row: Row) => string;
  className?: string;
};

const cell = "flex justify-between gap-4 py-1 before:shrink-0 before:text-muted before:content-[attr(data-label)] "
  + "md:table-cell md:px-4 md:py-3 md:before:content-none print:table-cell print:px-2 print:before:content-none";

/** A table on wide screens and on paper; on phones each row becomes a block with its labels. */
export function StackedTable<Row>({ label, columns, rows, keyOf, className = "" }: StackedTableProps<Row>) {
  const [heading, ...others] = columns;
  return (
    <table aria-label={label} className={`block w-full text-left md:table print:table ${className}`}>
      <thead className="hidden border-b border-line text-muted md:table-header-group print:table-header-group">
        <tr>{columns.map(({ title }) => <th key={title} scope="col" className="px-4 py-3 font-semibold print:px-2">{title}</th>)}</tr>
      </thead>
      <tbody className="block divide-y divide-line md:table-row-group print:table-row-group">
        {rows.map((row) => (
          <tr key={keyOf(row)} className="relative block p-4 md:table-row md:p-0 print:table-row">
            <td className="block pb-1 md:table-cell md:px-4 md:py-3 print:table-cell print:px-2">{heading.show(row)}</td>
            {others.map(({ title, show }) => <td key={title} data-label={title} className={cell}><div className="min-w-0 break-words">{show(row)}</div></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
