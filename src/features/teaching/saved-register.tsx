"use client";

import { useCallback } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDateTime } from "@/lib/format";
import type { RosterRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import type { Register } from "./attendance-tab";
import type { BasePath } from "./class-path";
import { ClassTable } from "./class-table";
import { attendanceChoices, RegisterForm, type Records } from "./register-form";

type SavedRegisterProps = {
  register: Register;
  classId: string;
  roster: RosterRow[];
  /** Closed registers can be read but not changed. */
  closed: boolean;
  listPath: BasePath;
  onSaved: (message: string) => Promise<void>;
};

/** Opens a register that was saved before, to change it or only to read it. */
export function SavedRegister({ register, classId, roster, closed, listPath, onSaved }: SavedRegisterProps) {
  const { db } = useSession();
  const answers = useQuery(useCallback(() => db.from("attendance_records").select("student_id,status").eq("session_id", register.id), [db, register.id]));
  if (answers.loading) return <Loading label="Opening attendance…" />;
  if (!answers.data) return <Notice tone="error"><p>This attendance could not be opened. Reload the page to try again.</p></Notice>;

  const records: Records = Object.fromEntries(answers.data.map(({ student_id, status }) => [student_id, status]));
  if (!closed) return <RegisterForm classId={classId} roster={roster} register={register} savedRecords={records} listPath={listPath} onSaved={onSaved} />;
  return (
    <div className="space-y-4">
      <h2 className="text-2xl">{formatDateTime(register.held_at)}</h2>
      {register.topic && <p>{register.topic}</p>}
      <Notice><p>The results are published, so attendance is closed.</p></Notice>
      <ClassTable
        roster={roster}
        columns={[{ label: "Attendance", valueOf: (student) => attendanceChoices.find(({ value }) => value === records[student.student_id])?.label ?? "Not marked" }]}
      />
      <ButtonLink href={listPath} tone="secondary">Back to attendance</ButtonLink>
    </div>
  );
}
