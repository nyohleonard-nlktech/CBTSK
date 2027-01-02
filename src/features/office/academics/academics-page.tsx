"use client";

import { useCallback, useState } from "react";
import { useSession } from "@/features/session/session";
import { RecordList } from "@/features/staff/record-list";
import { useQuery } from "@/lib/data/use-query";
import { formatCalendar, formatDate } from "@/lib/format";
import type { AcademicYearRow, CourseRow, YearStatus } from "@/lib/data/types";
import { Calendars, Semesters } from "./calendars";
import { GradingScale } from "./grading-scale";
import { NoticeList } from "./notice-list";

/** The lists that classes, results and notices are built from. */
export function AcademicsPage() {
  // A change in one list shows at once in the lists that depend on it.
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((current) => current + 1);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Academics</h1>
        <p className="mt-2 text-lg text-muted">School calendars, academic years, semesters, courses, the grading scale and notices. Plan the classes themselves under Classes.</p>
      </div>
      <Calendars onSaved={changed} />
      <AcademicYears key={`years-${version}`} onSaved={changed} />
      <Semesters key={`semesters-${version}`} />
      <Courses />
      <GradingScale />
      <NoticeList />
    </div>
  );
}

/** Stops a save with a message for the person, in the same shape as a refusal by the database. */
const refuse = (message: string) => ({ error: { code: "22023", message } });

const yearStatuses: Record<YearStatus, string> = { planned: "Planned", active: "Current", closed: "Closed" };

function AcademicYears({ onSaved }: { onSaved: () => void }) {
  const { db } = useSession();
  const calendars = useQuery(useCallback(() => db.from("study_calendars").select("*").order("created_at"), [db]));
  const load = useCallback(() => db.from("academic_years").select("*").order("code", { ascending: false }), [db]);
  if (!calendars.data) return null;
  const calendarList = calendars.data;
  type Values = Pick<AcademicYearRow, "label" | "code" | "status" | "calendar_id"> & { starts_on: string; ends_on: string };

  async function save({ starts_on, ends_on, ...values }: Values, id: string | null) {
    if (starts_on && ends_on && ends_on <= starts_on) return refuse("The year must end after it starts");
    const row = { ...values, starts_on: starts_on || null, ends_on: ends_on || null };
    const result = await (id ? db.from("academic_years").update(row).eq("id", id) : db.from("academic_years").insert(row));
    const secondCurrentYear = result.error?.code === "23505" && result.error.message.includes("academic_years_one_active");
    return secondCurrentYear ? refuse("This calendar already has a current year. Close that one first") : result;
  }

  return (
    <RecordList
      title="Academic years" noun="academic year" open save={save} onSaved={onSaved} load={load}
      description="Each school calendar has its own years, and one of them can be current. For example Regular 2026/2027 and Summer 2027 can both be current."
      fields={[
        { name: "calendar_id", label: "School calendar", type: "select", options: calendarList.map((item) => ({ value: item.id, label: formatCalendar(item) })), fixedAfterAdding: true },
        { name: "label", label: "Name", hint: "Any name you use, for example 2027/2028 or Summer 2027" },
        { name: "code", label: "Code", hint: "For example 2027-2028. Years are listed in the order of their codes." },
        { name: "starts_on", label: "Starts on", type: "date", optional: true },
        { name: "ends_on", label: "Ends on", type: "date", optional: true },
        { name: "status", label: "Status", type: "select", options: Object.entries(yearStatuses).map(([value, label]) => ({ value, label })) },
      ]}
      blank={{ calendar_id: calendarList[0]?.id ?? "", label: "", code: "", status: "planned", starts_on: "", ends_on: "" } as Values}
      toValues={(row) => ({ calendar_id: row.calendar_id, label: row.label, code: row.code, status: row.status, starts_on: row.starts_on ?? "", ends_on: row.ends_on ?? "" })}
      describe={(row) => ({
        title: row.label,
        detail: [calendarList.find(({ id }) => id === row.calendar_id)?.name ?? "", yearStatuses[row.status], row.starts_on ? `Starts ${formatDate(row.starts_on)}` : "", row.ends_on ? `Ends ${formatDate(row.ends_on)}` : ""],
      })}
    />
  );
}

function Courses() {
  const { db } = useSession();
  return (
    <RecordList
      title="Courses" noun="course"
      description="Each course is listed once. To teach it, add a class under Classes. A hidden course cannot be chosen for a new class."
      load={useCallback(() => db.from("courses").select("*").order("code"), [db])}
      fields={[
        { name: "code", label: "Code", hint: "The short name on timetables and results" },
        { name: "title", label: "Title" },
        { name: "credits", label: "Credits", hint: "A whole or half number, for example 3 or 1.5", optional: true },
        { name: "active", label: "Show when adding a class", type: "checkbox" },
      ]}
      blank={{ code: "", title: "", credits: "", active: true }}
      toValues={(row: CourseRow) => ({ code: row.code, title: row.title, credits: row.credits === null ? "" : String(Number(row.credits)), active: row.active })}
      describe={(row) => ({
        title: `${row.code} ${row.title}`,
        detail: [row.credits === null ? "No credits set" : `Credits: ${Number(row.credits)}`, row.active ? "" : "Hidden"],
      })}
      save={async ({ code, title, credits, active }, id) => {
        const number = credits.trim() ? Number(credits.replace(",", ".")) : null;
        // Also refuses text that is not a number, because twice "not a number" is not a whole number.
        if (number !== null && (!Number.isInteger(number * 2) || number < 0 || number > 100)) return refuse("Enter the credits as a whole or half number, or leave them empty");
        const row = { code: code.trim(), title: title.trim(), credits: number, active };
        return id ? db.from("courses").update(row).eq("id", id) : db.from("courses").insert(row);
      }}
    />
  );
}
