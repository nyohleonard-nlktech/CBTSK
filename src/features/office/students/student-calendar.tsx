"use client";

import { useCallback, useState } from "react";
import { SelectField } from "@/components/ui/field";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { DataClient } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { formatCalendar } from "@/lib/format";

async function loadCalendars(db: DataClient, studentId: string) {
  const [student, calendars] = await Promise.all([
    db.from("students").select("calendar_id").eq("id", studentId).single(), db.from("study_calendars").select("*").order("created_at"),
  ]);
  if (!student.data || !calendars.data) return { data: null, error: student.error ?? calendars.error };
  return { data: { current: student.data.calendar_id, calendars: calendars.data }, error: null };
}

/** The school calendar this student follows. It decides their semesters, classes and fees. */
export function StudentCalendar({ studentId }: { studentId: string }) {
  const { db } = useSession();
  const { data, reload } = useQuery(useCallback(() => loadCalendars(db, studentId), [db, studentId]));
  const [chosen, setChosen] = useState("");
  if (!data) return null;
  const calendar = data.calendars.find(({ id }) => id === data.current);
  if (data.calendars.length < 2) return <p><span className="block text-muted">School calendar</span>{calendar && formatCalendar(calendar)}</p>;
  const value = chosen || data.current;
  return (
    <ActionForm action={() => db.rpc("admin_set_student_calendar", { p_student_id: studentId, p_calendar_id: value })} onDone={reload} submitLabel="Save calendar" tone="secondary" disabled={value === data.current}>
      <SelectField label="School calendar" hint="Decides which semesters, classes and fees this student gets from now on." options={data.calendars.map((item) => ({ value: item.id, label: formatCalendar(item) }))} value={value} onChange={(event) => setChosen(event.target.value)} />
    </ActionForm>
  );
}
