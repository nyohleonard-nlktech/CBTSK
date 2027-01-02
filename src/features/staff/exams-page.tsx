"use client";

import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDateTime, fromCameroonInput, toCameroonInput } from "@/lib/format";
import type { ExamSessionRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { RecordList } from "./record-list";

const statuses: Record<ExamSessionRow["status"], string> = { scheduled: "Scheduled", completed: "Finished", cancelled: "Cancelled" };

/** Exam sessions. Applicants are placed in one, and given a score, on their own application page. */
export function ExamsPage() {
  const { db } = useSession();
  const intakes = useQuery(useCallback(() => db.from("admission_cycles").select("id,label").order("code", { ascending: false }), [db]));
  const load = useCallback(() => db.from("entrance_exam_sessions").select("*").order("starts_at", { ascending: false }), [db]);

  if (intakes.loading) return <Loading />;
  if (!intakes.data) return <Notice tone="error"><p>The exams could not be loaded. Reload the page to try again.</p></Notice>;
  return (
    <div className="space-y-6">
      <div><h1 className="text-4xl">Entrance exams</h1><p className="mt-2 text-lg text-muted">Add a session here. Then open an application to give that person a place, and later a score. People with a place are emailed when a session moves or is cancelled.</p></div>
      <RecordList
        title="Exam sessions" noun="exam session" open load={load}
        fields={[
          { name: "cycle_id", label: "Intake", type: "select", options: intakes.data.map(({ id, label }) => ({ value: id, label })), fixedAfterAdding: true },
          { name: "name", label: "Name", hint: "For example June exam, Kumba" },
          { name: "starts_at", label: "Starts", type: "datetime-local", hint: "Cameroon time" },
          { name: "ends_at", label: "Ends", type: "datetime-local", hint: "Cameroon time" },
          { name: "location", label: "Place" },
          { name: "status", label: "Status", type: "select", options: Object.entries(statuses).map(([value, label]) => ({ value, label })) },
        ]}
        blank={{ cycle_id: intakes.data[0]?.id ?? "", name: "", starts_at: "", ends_at: "", location: "", status: "scheduled" as ExamSessionRow["status"] }}
        toValues={(row: ExamSessionRow) => ({ cycle_id: row.cycle_id, name: row.name, starts_at: toCameroonInput(row.starts_at), ends_at: toCameroonInput(row.ends_at), location: row.location ?? "", status: row.status })}
        describe={(row) => ({ title: row.name, detail: [formatDateTime(row.starts_at), row.location ?? "", statuses[row.status]] })}
        save={async (values, id) => {
          if (values.ends_at <= values.starts_at) return { error: { code: "22023", message: "The exam must end after it starts" } };
          const row = { ...values, starts_at: fromCameroonInput(values.starts_at), ends_at: fromCameroonInput(values.ends_at) };
          return id ? db.from("entrance_exam_sessions").update(row).eq("id", id) : db.from("entrance_exam_sessions").insert(row);
        }}
      />
    </div>
  );
}
