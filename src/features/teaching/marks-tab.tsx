"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import type { ResultsStatus, RosterRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { classPath } from "./class-path";
import { ClassTable, EmptyClass, markOf } from "./class-table";
import type { ClassTabProps } from "./class-workspace";
import { ScoreForm } from "./score-form";
import { SendResults } from "./send-results";
import { TestList } from "./test-list";
import { scoreOf, type Test } from "./tests";

const lockedReasons: Record<Exclude<ResultsStatus, "open">, string> = {
  submitted: "These results are with the registrar, so marks cannot change. If something is wrong, ask the registrar to return them.",
  published: "These results are published and students can see them, so marks cannot change. If something is wrong, ask the registrar to return them.",
};

export function MarksTab({ summary, basePath, roster, onChanged }: ClassTabProps) {
  const params = useSearchParams();
  const { db } = useSession();
  const tests = useQuery(useCallback(
    () => db.from("assessment_components").select("*,grades(student_id,score)").eq("offering_id", summary.id).order("name").overrideTypes<Test[], { merge: false }>(),
    [db, summary.id]));

  if (tests.loading) return <Loading label="Loading marks…" />;
  if (!tests.data) return <Notice tone="error"><p>The marks could not be loaded. Reload the page to try again.</p></Notice>;

  const open = summary.results_status === "open";
  const openTest = tests.data.find(({ id }) => id === params.get("test"));
  const marksPath = classPath(basePath, summary.id, { tab: "marks" });
  async function refresh() {
    await Promise.all([tests.reload(), onChanged()]);
  }

  if (open && openTest && roster.length > 0) return <ScoreForm key={openTest.id} test={openTest} roster={roster} marksPath={marksPath} onSaved={refresh} />;
  return (
    <div className="space-y-8">
      {summary.results_status !== "open" && <Notice title="Marks are locked"><p>{lockedReasons[summary.results_status]}</p></Notice>}
      <TestList classId={summary.id} basePath={basePath} tests={tests.data} roster={roster} open={open} onChanged={refresh} />
      <section aria-labelledby="class-marks" className="space-y-4">
        <h2 id="class-marks" className="text-2xl">Marks of the class</h2>
        {roster.length === 0 ? <EmptyClass /> : (
          <>
            <p className="text-muted">The total is out of 100. It counts only the scores entered so far.</p>
            <ClassTable
              roster={roster}
              columns={[
                ...tests.data.map((test) => ({ label: `${test.name}, out of ${Number(test.max_score)}`, valueOf: (student: RosterRow) => scoreOf(test, student) ?? "No score" })),
                { label: "Total", valueOf: (student) => <strong>{markOf(student)}</strong> },
              ]}
            />
          </>
        )}
      </section>
      {open && <SendResults classId={summary.id} tests={tests.data} roster={roster} onSent={refresh} />}
    </div>
  );
}
