"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatTerm } from "@/lib/format";
import type { ClassSummary } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { classPath } from "./class-path";
import { ClassWorkspace } from "./class-workspace";
import { ResultsBadge } from "./results-badge";

const basePath = "/teach";

/** The lecturer's classes, or one of them when the address names it. */
export function ClassesPage() {
  const openId = useSearchParams().get("class");
  const { db } = useSession();
  const classes = useQuery(useCallback(() => db.rpc("list_classes", { p_view: "teaching" }, { get: true }), [db]));

  if (classes.loading) return <Loading label="Loading your classes…" />;
  if (!classes.data) return <Notice tone="error"><p>Your classes could not be loaded. Reload the page to try again.</p></Notice>;
  if (!openId) return <ClassList classes={classes.data} />;

  const summary = classes.data.find(({ id }) => id === openId);
  if (summary) return <ClassWorkspace key={openId} summary={summary} basePath={basePath} onChanged={classes.reload} />;
  return (
    <div className="space-y-4">
      <Notice tone="warning"><p>This class is not in your list. Ask the office if you should be teaching it.</p></Notice>
      <ButtonLink href={basePath} tone="secondary">See my classes</ButtonLink>
    </div>
  );
}

function ClassList({ classes }: { classes: ClassSummary[] }) {
  const { db } = useSession();
  const currentYear = useQuery(useCallback(() => db.from("academic_years").select("id").eq("status", "active"), [db]));
  if (currentYear.loading) return <Loading label="Loading your classes…" />;

  const isCurrent = (yearId: string) => Boolean(currentYear.data?.some(({ id }) => id === yearId));
  // The database sends the newest year first. The current year moves to the top.
  const yearIds = [...new Set(classes.map((item) => item.academic_year_id))].sort((a, b) => Number(isCurrent(b)) - Number(isCurrent(a)));

  return (
    <div className="space-y-8">
      <h1 className="text-4xl">My classes</h1>
      {classes.filter((item) => item.results_note).map((item) => <ReturnedNotice key={item.id} summary={item} />)}
      {classes.length === 0 && (
        <div className="card p-10 text-center">
          <p className="font-display text-2xl">No classes yet</p>
          <p className="mt-2 text-muted">Your classes appear here when the office gives them to you.</p>
        </div>
      )}
      {yearIds.map((yearId) => {
        const ofYear = classes.filter((item) => item.academic_year_id === yearId);
        return (
          <section key={yearId} aria-labelledby={`year-${yearId}`} className="space-y-4">
            <h2 id={`year-${yearId}`} className="text-2xl">{ofYear[0].academic_year}{isCurrent(yearId) && " (current year)"}</h2>
            <ul className="grid gap-4 md:grid-cols-2">{ofYear.map((item) => <ClassCard key={item.id} summary={item} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

function ReturnedNotice({ summary }: { summary: ClassSummary }) {
  return (
    <Notice tone="warning" title={`${summary.course_code}: the registrar returned your results`}>
      <p className="whitespace-pre-wrap">{summary.results_note}</p>
      <p><Link href={classPath(basePath, summary.id, { tab: "marks" })} className="text-link inline-flex min-h-11 items-center">Correct the marks and send them again</Link></p>
    </Notice>
  );
}

function ClassCard({ summary }: { summary: ClassSummary }) {
  const students = Number(summary.student_count);
  return (
    <li className="card relative space-y-2 p-5 hover:border-crest hover:bg-crest-tint">
      <h3 className="text-xl">
        {/* The link covers the whole card, so the card is one large target. */}
        <Link href={classPath(basePath, summary.id)} className="text-link after:absolute after:inset-0">{summary.course_code} {summary.course_title}</Link>
      </h3>
      <p>{summary.programme}, year {summary.study_year}, group {summary.section}</p>
      <p className="text-muted">{summary.campus}. {formatTerm(summary.term)}. {students} {students === 1 ? "student" : "students"}.</p>
      <ResultsBadge summary={summary} />
    </li>
  );
}
