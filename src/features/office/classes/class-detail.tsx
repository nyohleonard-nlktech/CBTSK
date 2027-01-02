"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ClassWorkspace } from "@/features/teaching/class-workspace";
import { formatTerm } from "@/lib/format";
import type { ClassSummary } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { countOf, Lecturers, ResultsBadge } from "./class-labels";
import { ClassSetup } from "./class-setup";
import { ClassTimetable } from "./class-timetable";

/** These three are drawn by ClassWorkspace, which lecturers use too. It has its own back link, heading and tabs. */
const workspaceTabs = ["students", "attendance", "marks"];

export function ClassDetail({ classId, tab }: { classId: string; tab: string }) {
  const { db } = useSession();
  const { data: summary, loading, reload } = useQuery(useCallback(
    () => db.rpc("list_classes", {}, { get: true }).eq("id", classId).maybeSingle(), [db, classId]));

  if (loading) return <Loading label="Opening class…" />;
  if (!summary) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Notice tone="error"><p>This class could not be opened. It may have been deleted. Check your connection and reload the page.</p></Notice>
      </div>
    );
  }

  const inWorkspace = workspaceTabs.includes(tab);
  return (
    <div className="space-y-6">
      <nav aria-label="Manage this class" className="no-print flex flex-wrap border-b border-line-strong">
        <TabLink classId={classId} tab="setup" label="Setup" current={!inWorkspace && tab !== "timetable"} />
        <TabLink classId={classId} tab="timetable" label="Timetable" current={tab === "timetable"} />
        <TabLink classId={classId} tab="students" label="Students, attendance and marks" current={inWorkspace} />
      </nav>
      {inWorkspace ? <ClassWorkspace summary={summary} basePath="/admin/classes" onChanged={reload} /> : (
        <>
          <BackLink yearId={summary.academic_year_id} />
          <ClassHeader summary={summary} />
          {tab === "timetable" ? <ClassTimetable classId={classId} /> : <ClassSetup summary={summary} onChanged={reload} />}
        </>
      )}
    </div>
  );
}

function BackLink({ yearId }: { yearId?: string }) {
  return (
    <Link href={yearId ? `/admin/classes?year=${yearId}` : "/admin/classes"} className="no-print text-link inline-flex min-h-11 items-center gap-2">
      <ArrowLeft aria-hidden="true" className="size-5" />All classes
    </Link>
  );
}

function ClassHeader({ summary }: { summary: ClassSummary }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 break-words">
        <h1 className="text-4xl">{summary.course_code} {summary.course_title}</h1>
        <p className="mt-1 text-lg text-muted">{summary.programme}, year {summary.study_year}, group {summary.section}. {summary.campus}.</p>
        <p className="text-muted">{summary.academic_year}, {formatTerm(summary.term).toLowerCase()}. {countOf(summary.student_count, "student")}.</p>
        <p className="mt-1"><Lecturers names={summary.lecturers} /></p>
      </div>
      <p><span className="mr-2 text-muted">Results</span><ResultsBadge status={summary.results_status} /></p>
    </header>
  );
}

function TabLink({ classId, tab, label, current }: { classId: string; tab: string; label: string; current: boolean }) {
  return (
    <Link
      href={`/admin/classes?class=${classId}&tab=${tab}`} scroll={false} aria-current={current ? "page" : undefined}
      className="-mb-px flex min-h-12 items-center border-b-4 border-transparent px-4 font-semibold text-muted hover:text-ink aria-[current=page]:border-crest aria-[current=page]:text-crest"
    >
      {label}
    </Link>
  );
}
