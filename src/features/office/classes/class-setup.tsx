"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { ClassSummary } from "@/lib/data/types";
import { ClassLecturers } from "./class-lecturers";
import { ClassResults } from "./class-results";
import { ClassStudents } from "./class-students";

export type ClassPanelProps = { summary: ClassSummary; onChanged: () => Promise<void> };

/** Who teaches the class, who attends it, and what happens to its results. */
export function ClassSetup({ summary, onChanged }: ClassPanelProps) {
  const results = <Panel title="Results"><ClassResults summary={summary} onChanged={onChanged} /></Panel>;
  const resultsNeedAction = summary.results_status === "submitted";
  return (
    <div className="max-w-3xl space-y-6">
      {resultsNeedAction && results}
      <Panel title="Lecturers"><ClassLecturers summary={summary} onChanged={onChanged} /></Panel>
      <Panel title="Students"><ClassStudents summary={summary} onChanged={onChanged} /></Panel>
      {!resultsNeedAction && results}
      <Panel title="Delete class"><DeleteClass summary={summary} /></Panel>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="card p-5 sm:p-6"><h2 className="mb-4 text-2xl">{title}</h2>{children}</section>;
}

function DeleteClass({ summary }: { summary: ClassSummary }) {
  const router = useRouter();
  const { db } = useSession();
  const [asking, setAsking] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-muted">For a class that was added by mistake. A class with attendance or marks cannot be deleted.</p>
      <Button tone="danger" onClick={() => setAsking(true)}>Delete class</Button>
      {asking && (
        <Modal title="Delete this class?" onClose={() => setAsking(false)}>
          <ActionForm
            action={() => db.rpc("admin_delete_class", { p_offering_id: summary.id })}
            onDone={() => router.replace(`/admin/classes?year=${summary.academic_year_id}`)}
            submitLabel="Delete class" tone="danger" successMessage="Deleted."
          >
            <p>{summary.course_code} {summary.course_title}, group {summary.section}, will be deleted with its class list and timetable. This cannot be undone.</p>
          </ActionForm>
        </Modal>
      )}
    </div>
  );
}
