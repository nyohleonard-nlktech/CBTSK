"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { ActionForm } from "@/features/staff/action-form";
import { useSession } from "@/features/session/session";
import { formatDateTime, fromCameroonInput, toCameroonInput } from "@/lib/format";
import type { AttendanceStatus, Lesson, RegisterRow, RosterRow } from "@/lib/data/types";
import type { BasePath } from "./class-path";
import { useLeaveWarning } from "./use-leave-warning";

export const attendanceChoices: { value: AttendanceStatus; label: string }[] = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

/** What was chosen for each student, by student id. A student without a choice is not in it. */
export type Records = Record<string, AttendanceStatus>;

/** The choice in the lesson list for a lesson that is not on the timetable. */
const otherTime = "other";

type RegisterFormProps = {
  classId: string;
  roster: RosterRow[];
  /** The register to change. Without it, a new one is made. */
  register?: RegisterRow;
  savedRecords?: Records;
  /** For a new register: lessons that have started and have no attendance yet. */
  lessons?: Lesson[];
  /** The lesson that is chosen when the form opens. */
  lessonId?: string | null;
  listPath: BasePath;
  onSaved: (message: string) => Promise<void>;
};

/** Takes the attendance of one lesson, or changes it. */
export function RegisterForm({ classId, roster, register, savedRecords = {}, lessons = [], lessonId, listPath, onSaved }: RegisterFormProps) {
  const { db } = useSession();
  const [lesson, setLesson] = useState(register?.timetable_event_id ?? lessonId ?? (register || lessons.length === 0 ? otherTime : ""));
  const [heldAt, setHeldAt] = useState(register ? toCameroonInput(register.held_at) : "");
  const [topic, setTopic] = useState(register?.topic ?? "");
  const [records, setRecords] = useState(savedRecords);
  const [unsaved, setUnsaved] = useState(false);
  useLeaveWarning(unsaved);

  const unmarked = roster.filter(({ student_id }) => !records[student_id]);
  const noneMarked = unmarked.length === roster.length;

  function mark(students: RosterRow[], status: AttendanceStatus) {
    setRecords((current) => ({ ...current, ...Object.fromEntries(students.map(({ student_id }) => [student_id, status])) }));
    setUnsaved(true);
  }

  async function save() {
    if (unmarked.length > 0) {
      return { error: { code: "22023", message: `Mark every student before you save. Not marked yet: ${unmarked.map(({ display_name }) => display_name).join(", ")}` } };
    }
    return db.rpc("save_attendance", {
      p_offering_id: classId,
      p_session_id: register?.id ?? null,
      p_lesson_id: lesson === otherTime ? null : lesson,
      p_held_at: lesson === otherTime ? fromCameroonInput(heldAt) : null,
      p_topic: topic,
      // Only people who are in the class now. An old register can also name someone who left.
      p_records: Object.fromEntries(roster.map(({ student_id }) => [student_id, records[student_id]])),
    });
  }

  function afterSaving() {
    const time = lesson === otherTime ? fromCameroonInput(heldAt) : register?.held_at ?? lessons.find(({ id }) => id === lesson)?.starts_at;
    return onSaved(`Attendance saved for ${formatDateTime(time)}.`);
  }

  return (
    <section aria-labelledby="register-title" className="max-w-3xl space-y-6">
      <h2 id="register-title" className="text-2xl">{register ? "Change attendance" : "Take attendance"}</h2>
      <ActionForm
        action={save}
        onDone={afterSaving}
        submitLabel="Save attendance"
        extraButtons={<ButtonLink href={listPath} tone="secondary">Cancel</ButtonLink>}
      >
        {register?.timetable_event_id && <p className="font-semibold">{formatDateTime(register.held_at)}</p>}
        {!register && lessons.length > 0 && (
          <SelectField
            label="Lesson" required placeholder="Choose the lesson" value={lesson}
            options={[...lessons.map(({ id, starts_at }) => ({ value: id, label: formatDateTime(starts_at) })), { value: otherTime, label: "Another date and time" }]}
            onChange={(event) => { setLesson(event.target.value); setUnsaved(true); }}
          />
        )}
        {lesson === otherTime && (
          <TextField
            label="When was the lesson?" hint="Cameroon time" type="datetime-local" required value={heldAt}
            onChange={(event) => { setHeldAt(event.target.value); setUnsaved(true); }}
          />
        )}
        <TextField label="Topic" optional value={topic} onChange={(event) => { setTopic(event.target.value); setUnsaved(true); }} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status">{roster.length - unmarked.length} of {roster.length} marked</p>
          {/* Fills only the empty rows, so choices already made are kept. */}
          {unmarked.length > 0 && <Button tone="secondary" onClick={() => mark(unmarked, "present")}>{noneMarked ? "Mark everyone present" : "Mark the rest present"}</Button>}
        </div>
        <ul className="card divide-y divide-line">
          {roster.map((student) => <StudentChoice key={student.student_id} student={student} chosen={records[student.student_id]} onChoose={(status) => mark([student], status)} />)}
        </ul>
      </ActionForm>
    </section>
  );
}

function StudentChoice({ student, chosen, onChoose }: { student: RosterRow; chosen?: AttendanceStatus; onChoose: (status: AttendanceStatus) => void }) {
  const nameId = `student-${student.student_id}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <p id={nameId} className="min-w-0 font-semibold">{student.display_name}<span className="block font-normal text-muted">{student.matricule}</span></p>
      <div role="radiogroup" aria-labelledby={nameId} className="grid w-full grid-cols-4 gap-1 sm:w-96">
        {attendanceChoices.map(({ value, label }) => (
          <label key={value} className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-control border border-line-strong text-base has-checked:border-crest has-checked:bg-crest-tint has-checked:font-semibold">
            <input type="radio" name={nameId} value={value} checked={chosen === value} onChange={() => onChoose(value)} className="size-5 accent-crest" />
            {label}
          </label>
        ))}
      </div>
    </li>
  );
}
