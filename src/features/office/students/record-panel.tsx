"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { SelectField, TextField } from "@/components/ui/field";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { StudentProfile, StudentStatus } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate } from "@/lib/format";
import { StudentCalendar } from "./student-calendar";
import { CorrectStudentMatricule, isWaiting, WaitingAccount } from "./waiting-account";
import { statusOptions, studentStatuses, studyYearOptions } from "./student-status";

/** Changes the year of study and the status, and shows every earlier status. */
export function RecordPanel({ student, onSaved }: { student: StudentProfile; onSaved: () => Promise<void> }) {
  const { db } = useSession();
  const history = useQuery(useCallback(
    () => db.from("student_status_history").select("*").eq("student_id", student.id).order("changed_at", { ascending: false }), [db, student.id]));
  const [studyYear, setStudyYear] = useState(student.study_year);
  const [status, setStatus] = useState(student.status);
  const [reason, setReason] = useState("");
  const newStatus = status !== student.status;
  const unchanged = !newStatus && studyYear === student.study_year;

  return (
    <div className="space-y-6">
      {isWaiting(student) && <WaitingAccount key={student.email} student={student} onSaved={onSaved} />}
      <ActionForm
        action={() => db.rpc("admin_update_student", { p_student_id: student.id, p_study_year: studyYear, p_status: status, p_reason: newStatus ? reason.trim() : null })}
        onDone={async () => { setReason(""); await Promise.all([onSaved(), history.reload()]); }}
        submitLabel="Save record" disabled={unchanged || (newStatus && !reason.trim())}
      >
        <SelectField label="Year of study" options={studyYearOptions} value={String(studyYear)} onChange={(event) => setStudyYear(Number(event.target.value))} />
        <SelectField
          label="Status" hint="Only active students are added when you fill a class or charge a fee."
          options={statusOptions} value={status} onChange={(event) => setStatus(event.target.value as StudentStatus)}
        />
        {newStatus && <TextField label="Reason" hint="Kept in the history below. The student can see it." required value={reason} onChange={(event) => setReason(event.target.value)} />}
      </ActionForm>
      <StudentCalendar studentId={student.id} />

      <div>
        <h3 className="text-lg">Status history</h3>
        {history.loading ? <Loading /> : !history.data ? <p className="mt-2 text-danger">The history could not be loaded.</p>
          : history.data.length === 0 ? <p className="mt-2 text-muted">The status has not changed yet.</p> : (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {history.data.map((change) => (
                <li key={change.id} className="py-3">
                  <p className="font-semibold">{change.old_status && `${statusLabel(change.old_status)} to `}{statusLabel(change.new_status)}</p>
                  <p className="text-muted">{formatDate(change.changed_at)}</p>
                  {change.reason && <p className="break-words">{change.reason}</p>}
                </li>
              ))}
            </ul>
          )}
      </div>
      {student.application_id
        ? <Link href={`/admin/applications?application=${student.application_id}`} className="text-link inline-flex min-h-11 items-center">Open the application</Link>
        : <CorrectStudentMatricule key={student.matricule} student={student} onSaved={onSaved} />}
    </div>
  );
}

const statusLabel = (status: string) => studentStatuses[status as StudentStatus]?.label ?? status;
