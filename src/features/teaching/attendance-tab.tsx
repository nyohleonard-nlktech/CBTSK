"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDateTime } from "@/lib/format";
import { addDays } from "@/lib/week";
import type { DataClient } from "@/lib/data/client";
import type { AttendanceStatus, RegisterRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { attendanceChoices, RegisterForm } from "./register-form";
import { SavedRegister } from "./saved-register";
import { EmptyClass } from "./class-table";
import { classPath } from "./class-path";
import type { ClassTabProps } from "./class-workspace";

export type Register = RegisterRow & { attendance_records: { status: AttendanceStatus }[] };

/** The registers of a class, and its lessons that have started, both newest first. */
async function loadAttendance(db: DataClient, classId: string) {
  const now = new Date();
  const [registers, lessons] = await Promise.all([
    db.from("attendance_sessions").select("*,attendance_records(status)").eq("offering_id", classId).order("held_at", { ascending: false })
      .overrideTypes<Register[], { merge: false }>(),
    db.rpc("list_timetable", { p_from: addDays(now, -370).toISOString(), p_to: now.toISOString(), p_offering_id: classId }, { get: true }),
  ]);
  const error = registers.error ?? lessons.error;
  if (error) return { data: null, error };
  return { error: null, data: { registers: registers.data ?? [], lessons: [...(lessons.data ?? [])].reverse() } };
}

export function AttendanceTab({ summary, basePath, roster, onChanged }: ClassTabProps) {
  const params = useSearchParams();
  const { db } = useSession();
  const attendance = useQuery(useCallback(() => loadAttendance(db, summary.id), [db, summary.id]));
  const [savedMessage, setSavedMessage] = useState("");

  if (roster.length === 0) return <EmptyClass />;
  if (attendance.loading) return <Loading label="Loading attendance…" />;
  if (!attendance.data) return <Notice tone="error"><p>Attendance could not be loaded. Reload the page to try again.</p></Notice>;

  const { registers, lessons } = attendance.data;
  const closed = summary.results_status === "published";
  const listPath = classPath(basePath, summary.id, { tab: "attendance" });
  const lessonId = params.get("lesson");
  const registerId = params.get("register");
  const register = registers.find((item) => (lessonId ? item.timetable_event_id === lessonId : item.id === registerId));

  async function afterSaving(message: string) {
    setSavedMessage(message);
    // Changes the address without asking the server for the page again, which is slow on phones.
    window.history.replaceState(null, "", listPath);
    await Promise.all([attendance.reload(), onChanged()]);
  }

  if (register) return <SavedRegister key={register.id} register={register} classId={summary.id} roster={roster} closed={closed} listPath={listPath} onSaved={afterSaving} />;
  if (!closed && (lessonId || registerId === "new")) {
    const openLessons = lessons.filter((lesson) => !registers.some((item) => item.timetable_event_id === lesson.id));
    const lessonFound = openLessons.some((lesson) => lesson.id === lessonId);
    return (
      <div className="space-y-6">
        {lessonId && !lessonFound && <Notice tone="warning"><p>This lesson has not started yet, or it was removed from the timetable. You can choose another lesson below.</p></Notice>}
        <RegisterForm classId={summary.id} roster={roster} lessons={openLessons} lessonId={lessonFound ? lessonId : null} listPath={listPath} onSaved={afterSaving} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {closed
        ? <Notice><p>The results are published, so attendance is closed. You can still read it.</p></Notice>
        : <ButtonLink href={classPath(basePath, summary.id, { tab: "attendance", register: "new" })}>Take attendance</ButtonLink>}
      {savedMessage && <Notice tone="success"><p>{savedMessage}</p></Notice>}
      {registers.length === 0 ? <p className="card p-8 text-center text-muted">No attendance taken yet.</p> : (
        <ul className="card divide-y divide-line">
          {registers.map((item) => (
            <li key={item.id} className="relative space-y-1 p-5 hover:bg-crest-tint">
              {/* The link covers the whole row, so the row is one large target. */}
              <Link href={classPath(basePath, summary.id, { tab: "attendance", register: item.id })} className="text-link after:absolute after:inset-0">{formatDateTime(item.held_at)}</Link>
              {item.topic && <p>{item.topic}</p>}
              <p className="text-muted">{countStatuses(item)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "18 present, 1 late, 2 absent, 0 excused" */
function countStatuses(register: Register): string {
  return attendanceChoices
    .map(({ value, label }) => `${register.attendance_records.filter(({ status }) => status === value).length} ${label.toLowerCase()}`)
    .join(", ");
}
