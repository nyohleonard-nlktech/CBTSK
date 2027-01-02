"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useSession } from "@/features/session/session";
import { WeekSchedule } from "@/features/shared/week-schedule";
import { ActionForm } from "@/features/staff/action-form";
import { formatDate, formatDateTime, fromCameroonInput } from "@/lib/format";
import type { Lesson } from "@/lib/data/types";
import { countOf } from "./class-labels";

export function ClassTimetable({ classId }: { classId: string }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ lesson: Lesson; reload: () => Promise<void> } | null>(null);
  const [message, setMessage] = useState("");
  const [week, setWeek] = useState<Date | undefined>(undefined);

  function onAdded(text: string, firstLesson: Date) {
    setMessage(text);
    setWeek(firstLesson);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => setAdding(true)}>Add lessons</Button>
        <p role="status" className="text-success">{message}</p>
      </div>
      {/* A new key opens the week of the lessons that were just added. */}
      <WeekSchedule
        key={week?.getTime()} startAt={week} classId={classId}
        detail={(lesson) => [lesson.venue, lesson.lecturers ?? "No lecturer yet"].filter(Boolean).join(", ")}
        actions={(lesson, reload) => <Button tone="secondary" aria-label={`Remove the lesson of ${formatDateTime(lesson.starts_at)}`} onClick={() => setRemoving({ lesson, reload })}>Remove</Button>}
      />
      {adding && <AddLessons classId={classId} onAdded={onAdded} onClose={() => setAdding(false)} />}
      {removing && (
        <RemoveLesson lesson={removing.lesson} onRemoved={setMessage} onClose={async () => { setRemoving(null); await removing.reload(); }} onCancel={() => setRemoving(null)} />
      )}
    </div>
  );
}

function AddLessons({ classId, onAdded, onClose }: { classId: string; onAdded: (message: string, firstLesson: Date) => void; onClose: () => void }) {
  const { db } = useSession();
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [room, setRoom] = useState("");
  const [until, setUntil] = useState("");

  async function add() {
    const result = await db.rpc("admin_add_lessons", {
      p_offering_id: classId, p_starts_at: fromCameroonInput(`${date}T${start}`), p_ends_at: fromCameroonInput(`${date}T${end}`), p_venue: room, p_until: until || null,
    });
    if (!result.error) onAdded(`${countOf(result.data, "lesson")} added from ${formatDate(date)}.`, new Date(fromCameroonInput(`${date}T${start}`)));
    return result;
  }

  return (
    <Modal title="Add lessons" onClose={onClose}>
      <ActionForm action={add} onDone={onClose} submitLabel="Add to the timetable">
        <p className="text-muted">Choose the lecturers and students under Setup first. Then a lesson that clashes with their other lessons is refused.</p>
        <TextField label="Date" hint="The day of the first lesson" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Starts" hint="Cameroon time" type="time" required value={start} onChange={(event) => setStart(event.target.value)} />
          <TextField label="Ends" hint="Cameroon time" type="time" required value={end} onChange={(event) => setEnd(event.target.value)} />
        </div>
        <TextField label="Room" hint="Write the same room the same way each time, so that clashes are found." required value={room} onChange={(event) => setRoom(event.target.value)} />
        <TextField label="Repeat every week until" hint="Leave empty for one lesson. If one week has a clash, no lesson is added." type="date" optional min={date || undefined} value={until} onChange={(event) => setUntil(event.target.value)} />
      </ActionForm>
    </Modal>
  );
}

type RemoveLessonProps = { lesson: Lesson; onRemoved: (message: string) => void; onClose: () => Promise<void>; onCancel: () => void };

function RemoveLesson({ lesson, onRemoved, onClose, onCancel }: RemoveLessonProps) {
  const { db } = useSession();
  const [following, setFollowing] = useState(false);

  async function remove() {
    const result = await db.rpc("admin_delete_lesson", { p_lesson_id: lesson.id, p_following: following });
    if (!result.error) onRemoved(`${countOf(result.data, "lesson")} removed.`);
    return result;
  }

  return (
    <Modal title="Remove lesson?" onClose={onCancel}>
      <ActionForm action={remove} onDone={onClose} submitLabel={following ? "Remove this and later lessons" : "Remove this lesson"} tone="danger">
        <p>{formatDateTime(lesson.starts_at)}{lesson.venue && `, ${lesson.venue}`}.</p>
        {lesson.attendance_session_id && <p>Attendance was already taken for this lesson. It stays in the record.</p>}
        <CheckboxField label="Also remove the later lessons of this class at the same weekly time" checked={following} onChange={(event) => setFollowing(event.target.checked)} />
      </ActionForm>
    </Modal>
  );
}
