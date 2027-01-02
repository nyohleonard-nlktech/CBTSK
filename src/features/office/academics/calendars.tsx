"use client";

import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { RecordList } from "@/features/staff/record-list";
import { formatCalendar, formatDate, formatTerm, monthOptions, termNumbers } from "@/lib/format";
import type { CalendarRow, TermRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";

/** Stops a save with a message for the person, in the same shape as a refusal by the database. */
const refuse = (message: string) => ({ error: { code: "22023", message } });

/** The rhythms of the school, such as August to May, or June to September. */
export function Calendars({ onSaved }: { onSaved: () => void }) {
  const { db } = useSession();
  return (
    <RecordList
      title="School calendars" noun="calendar" onSaved={onSaved}
      description="When people study. Add one for each group that starts and ends in different months, and give it any name you like. Every student follows one calendar."
      load={useCallback(() => db.from("study_calendars").select("*").order("created_at"), [db])}
      fields={[
        { name: "name", label: "Name", hint: "For example Regular, Summer or January session" },
        { name: "start_month", label: "Starts in", type: "select", options: monthOptions },
        { name: "end_month", label: "Ends in", type: "select", options: monthOptions },
        { name: "description", label: "Description", hint: "Shown on the public academic calendar.", type: "textarea", optional: true },
        { name: "open_to_applicants", label: "New applicants can choose it", type: "checkbox" },
      ]}
      blank={{ name: "", start_month: "", end_month: "", description: "", open_to_applicants: true }}
      toValues={(row: CalendarRow) => ({ name: row.name, start_month: String(row.start_month), end_month: String(row.end_month), description: row.description ?? "", open_to_applicants: row.open_to_applicants })}
      describe={(row) => ({ title: formatCalendar(row), detail: [row.open_to_applicants ? "Open to applicants" : "Not open to applicants"] })}
      save={(values, id) => {
        const row = { name: values.name.trim(), start_month: Number(values.start_month), end_month: Number(values.end_month), description: values.description.trim() || null, open_to_applicants: values.open_to_applicants };
        return id ? db.from("study_calendars").update(row).eq("id", id) : db.from("study_calendars").insert(row);
      }}
    />
  );
}

const range = (from: string | null, to: string | null) => (from && to ? `${formatDate(from)} to ${formatDate(to)}` : "dates not set");

/** The semesters of each academic year, with registration dates and credit limits. */
export function Semesters() {
  const { db } = useSession();
  const years = useQuery(useCallback(() => db.from("academic_years").select("id,label,status").order("code", { ascending: false }), [db]));
  const load = useCallback(() => db.from("academic_terms").select("*").order("term"), [db]);
  if (years.loading) return <Loading />;
  if (!years.data) return <Notice tone="error"><p>The semesters could not be loaded. Reload the page to try again.</p></Notice>;
  const list = years.data;
  const labelOf = (id: string) => list.find((year) => year.id === id)?.label ?? "Academic year";

  type Values = {
    academic_year_id: string; term: string; starts_on: string; ends_on: string; registration_opens_on: string; registration_closes_on: string;
    min_credits: string; max_credits: string; needs_approval: boolean;
  };
  async function save(values: Values, id: string | null) {
    const { starts_on, ends_on, registration_opens_on: opens, registration_closes_on: closes } = values;
    const [least, most] = [values.min_credits, values.max_credits].map((text) => (text.trim() ? Number(text.replace(",", ".")) : null));
    if (starts_on && ends_on && ends_on <= starts_on) return refuse("The semester must end after it starts");
    if (Boolean(opens) !== Boolean(closes)) return refuse("Enter both registration dates, or leave both empty");
    if (opens && closes && closes < opens) return refuse("Registration must close after it opens");
    if (most === null || !(most > 0) || most > 100) return refuse("Enter the most credits as a number, for example 18");
    if (least !== null && !(least >= 0 && least <= most)) return refuse("The least credits must be a number, and not more than the most");
    const row = {
      academic_year_id: values.academic_year_id, term: values.term, starts_on: starts_on || null, ends_on: ends_on || null,
      registration_opens_on: opens || null, registration_closes_on: closes || null, min_credits: least, max_credits: most, needs_approval: values.needs_approval,
    };
    return id ? db.from("academic_terms").update(row).eq("id", id) : db.from("academic_terms").insert(row);
  }

  return (
    <RecordList
      title="Semesters" noun="semester" save={save} load={load}
      description="For each semester, set when it runs, when students can register for courses, and how many credits they may take. A course's own credits are set under Courses."
      fields={[
        { name: "academic_year_id", label: "Academic year", type: "select", options: list.map(({ id, label }) => ({ value: id, label })), fixedAfterAdding: true },
        { name: "term", label: "Semester", type: "select", options: termNumbers.map((value) => ({ value, label: formatTerm(value) })), fixedAfterAdding: true },
        { name: "starts_on", label: "Classes start on", type: "date", optional: true },
        { name: "ends_on", label: "Classes end on", type: "date", optional: true },
        { name: "registration_opens_on", label: "Registration opens on", type: "date", hint: "Leave both registration dates empty if students do not choose their own courses.", optional: true },
        { name: "registration_closes_on", label: "Last day to register", type: "date", optional: true },
        { name: "min_credits", label: "Least credits per student", optional: true },
        { name: "max_credits", label: "Most credits per student", hint: "For example 18. A student cannot send a registration above this." },
        { name: "needs_approval", label: "The office approves each registration", type: "checkbox" },
      ]}
      blank={{ academic_year_id: list.find(({ status }) => status === "active")?.id ?? "", term: "1", starts_on: "", ends_on: "", registration_opens_on: "", registration_closes_on: "", min_credits: "", max_credits: "", needs_approval: true } as Values}
      toValues={(row: TermRow) => ({
        academic_year_id: row.academic_year_id, term: row.term, starts_on: row.starts_on ?? "", ends_on: row.ends_on ?? "",
        registration_opens_on: row.registration_opens_on ?? "", registration_closes_on: row.registration_closes_on ?? "",
        min_credits: row.min_credits === null ? "" : String(Number(row.min_credits)), max_credits: String(Number(row.max_credits)), needs_approval: row.needs_approval,
      })}
      describe={(row) => ({
        title: `${labelOf(row.academic_year_id)}, ${formatTerm(row.term)}`,
        detail: [
          `Classes: ${range(row.starts_on, row.ends_on)}`, `Registration: ${range(row.registration_opens_on, row.registration_closes_on)}`,
          `Credits: ${row.min_credits === null ? "up to" : `${Number(row.min_credits)} to`} ${Number(row.max_credits)}`,
        ],
      })}
    />
  );
}
