"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatTerm } from "@/lib/format";
import type { ClassSummary, RosterRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { AttendanceTab } from "./attendance-tab";
import { classPath, type BasePath, type ClassTab } from "./class-path";
import { MarksTab } from "./marks-tab";
import { ResultsBadge } from "./results-badge";
import { StudentsTab } from "./students-tab";

const tabs: { id: ClassTab; label: string }[] = [
  { id: "students", label: "Students" },
  { id: "attendance", label: "Attendance" },
  { id: "marks", label: "Marks" },
];

type ClassWorkspaceProps = {
  summary: ClassSummary;
  /** The page that shows the class, for example "/teach" or "/admin/classes". */
  basePath: BasePath;
  /** Fetches the summary again after something changed. */
  onChanged: () => Promise<void>;
};

/** What every tab receives. */
export type ClassTabProps = ClassWorkspaceProps & { roster: RosterRow[] };

/** One class: its students, attendance and marks. For its lecturers and for the office. */
export function ClassWorkspace({ summary, basePath, onChanged }: ClassWorkspaceProps) {
  const params = useSearchParams();
  const { db } = useSession();
  const roster = useQuery(useCallback(() => db.rpc("class_roster", { p_offering_id: summary.id }, { get: true }), [db, summary.id]));
  const active = tabs.find(({ id }) => id === params.get("tab"))?.id ?? "students";

  async function refresh() {
    await Promise.all([roster.reload(), onChanged()]);
  }

  return (
    <div className="space-y-6">
      <Link href={basePath} className="text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft aria-hidden="true" className="size-5" />All classes</Link>
      <ClassHeader summary={summary} />
      {summary.results_note && (
        <Notice tone="warning" title="The registrar returned these results">
          <p className="whitespace-pre-wrap">{summary.results_note}</p>
          <p>Correct the marks, then send the results again.</p>
        </Notice>
      )}
      <nav aria-label="Parts of this class" className="flex border-b border-line-strong">
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            href={classPath(basePath, summary.id, { tab: id })}
            scroll={false}
            aria-current={id === active ? "page" : undefined}
            className="-mb-px flex min-h-12 items-center border-b-4 border-transparent px-3 font-semibold text-muted hover:text-ink aria-[current=page]:border-crest aria-[current=page]:text-crest sm:px-4"
          >
            {label}
          </Link>
        ))}
      </nav>
      {roster.loading ? <Loading label="Loading the class list…" />
        : !roster.data ? <Notice tone="error"><p>The class list could not be loaded. Reload the page to try again.</p></Notice>
        : <ActiveTab tab={active} summary={summary} basePath={basePath} roster={roster.data} onChanged={refresh} />}
    </div>
  );
}

function ActiveTab({ tab, ...props }: ClassTabProps & { tab: ClassTab }) {
  if (tab === "attendance") return <AttendanceTab {...props} />;
  if (tab === "marks") return <MarksTab {...props} />;
  return <StudentsTab {...props} />;
}

function ClassHeader({ summary }: { summary: ClassSummary }) {
  return (
    <header className="space-y-2">
      <h1 className="text-4xl">{summary.course_code} {summary.course_title}</h1>
      <p className="text-lg text-muted">{summary.programme}, year {summary.study_year}, group {summary.section}. {summary.campus}.</p>
      <p className="text-muted">{summary.academic_year}, {formatTerm(summary.term)}. Lecturer: {summary.lecturers ?? "not chosen yet"}.</p>
      <ResultsBadge summary={summary} />
    </header>
  );
}
