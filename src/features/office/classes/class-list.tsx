"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatTerm, termNumbers } from "@/lib/format";
import type { DataClient } from "@/lib/data/client";
import type { ClassSummary, ResultsStatus } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { AddClass } from "./add-class";
import { Lecturers, ResultsBadge, resultsStates } from "./class-labels";

/** Empty text means no filter. For the year it means the current one. */
export type ClassFilters = { year: string; term: string; programme: string; results?: ResultsStatus };

/** Filters are part of the address, so the back button and shared links work. */
function listPath(filters: ClassFilters): string {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `/admin/classes${query.size ? `?${query}` : ""}`;
}

/** The lists that a class is put together from. */
async function loadChoices(db: DataClient) {
  const [years, courses, programmes, campuses] = await Promise.all([
    db.from("academic_years").select("id,label,status").order("code", { ascending: false }),
    db.from("courses").select("id,code,title").eq("active", true).order("code"),
    db.from("programmes").select("id,name,active").order("name"),
    db.from("campuses").select("id,name").eq("active", true).order("name"),
  ]);
  const error = [years, courses, programmes, campuses].find((result) => result.error)?.error;
  if (error) return { data: null, error };
  return { error: null, data: { years: years.data ?? [], courses: courses.data ?? [], programmes: programmes.data ?? [], campuses: campuses.data ?? [] } };
}
export type Choices = NonNullable<Awaited<ReturnType<typeof loadChoices>>["data"]>;

export function ClassList({ filters }: { filters: ClassFilters }) {
  const router = useRouter();
  const { db } = useSession();
  const choices = useQuery(useCallback(() => loadChoices(db), [db]));
  const [adding, setAdding] = useState(false);

  if (choices.loading) return <Loading />;
  if (!choices.data) return <Notice tone="error"><p>The classes could not be loaded. Reload the page to try again.</p></Notice>;

  const { years, courses, programmes } = choices.data;
  const year = years.find(({ id }) => id === filters.year) ?? years.find(({ status }) => status === "active") ?? years[0];
  const show = (change: Partial<ClassFilters>) => router.push(listPath({ ...filters, ...change }), { scroll: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl">Classes</h1>
          <p className="mt-2 text-lg text-muted">A class is one course, taught to one group in one semester.</p>
        </div>
        {year && courses.length > 0 && <Button onClick={() => setAdding(true)}>Add class</Button>}
      </div>

      {!year ? <SetupNeeded title="Add an academic year first" text="Every class belongs to an academic year." /> : (
        <>
          {courses.length === 0 && <SetupNeeded title="Add a course first" text="There is no course to teach yet. Add one, then come back to add its class." />}
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Academic year" value={year.id} onChange={(event) => show({ year: event.target.value })}
              options={years.map(({ id, label, status }) => ({ value: id, label: status === "active" ? `${label} (current)` : label }))} />
            <SelectField label="Semester" value={filters.term} onChange={(event) => show({ term: event.target.value })}
              options={[{ value: "", label: "All semesters" }, ...termNumbers.map((term) => ({ value: term, label: formatTerm(term) }))]} />
            <SelectField label="Programme" value={filters.programme} onChange={(event) => show({ programme: event.target.value })}
              options={[{ value: "", label: "All programmes" }, ...programmes.map(({ id, name }) => ({ value: id, label: name }))]} />
          </div>
          <ClassesOfYear yearId={year.id} filters={filters} />
        </>
      )}
      {adding && year && <AddClass choices={choices.data} year={year} term={filters.term} programmeId={filters.programme} onClose={() => setAdding(false)} />}
    </div>
  );
}

function SetupNeeded({ title, text }: { title: string; text: string }) {
  return (
    <div className="card p-8 text-center sm:p-10">
      <p className="font-display text-2xl">{title}</p>
      <p className="mt-2 text-muted">{text}</p>
      <ButtonLink href="/admin/academics" className="mt-4">Go to Academics</ButtonLink>
    </div>
  );
}

function ClassesOfYear({ yearId, filters }: { yearId: string; filters: ClassFilters }) {
  const { db } = useSession();
  const classes = useQuery(useCallback(() => db.rpc("list_classes", { p_academic_year_id: yearId }, { get: true }), [db, yearId]));
  if (classes.loading) return <Loading />;
  if (!classes.data) return <Notice tone="error"><p>The classes could not be loaded. Reload the page to try again.</p></Notice>;

  const inGroup = classes.data.filter((row) => (!filters.term || row.term === filters.term) && (!filters.programme || row.programme_id === filters.programme));
  const waiting = inGroup.filter((row) => row.results_status === "submitted");
  // Results that the registrar must act on come first.
  const ordered = [...waiting, ...inGroup.filter((row) => row.results_status !== "submitted")];
  const rows = ordered.filter((row) => !filters.results || row.results_status === filters.results);
  const states: (ResultsStatus | undefined)[] = [undefined, "submitted", "open", "published"];

  return (
    <>
      <nav aria-label="Filter by results" className="flex flex-wrap gap-2">
        {states.map((state) => (
          <Link
            key={state ?? "all"}
            href={listPath({ ...filters, results: state })}
            scroll={false}
            aria-current={state === filters.results ? "true" : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-white px-3 font-semibold hover:border-crest aria-[current=true]:border-crest aria-[current=true]:bg-crest aria-[current=true]:text-white"
          >
            {state ? resultsStates[state].label : "All"}
            <span className="font-normal">{state ? inGroup.filter((row) => row.results_status === state).length : inGroup.length}</span>
          </Link>
        ))}
      </nav>
      {rows.length > 0 ? <ClassTable rows={rows} /> : (
        <div className="card p-10 text-center">
          <p className="font-display text-2xl">No classes here</p>
          <p className="mt-2 text-muted">{classes.data.length === 0 ? "This academic year has no classes yet." : "No class matches these filters."}</p>
          {classes.data.length > 0 && <Link href={listPath({ year: yearId, term: "", programme: "" })} className="text-link mt-4 inline-flex min-h-11 items-center">Show all classes of this year</Link>}
        </div>
      )}
    </>
  );
}

/** A table on wide screens; on phones each row becomes a block with its labels. */
function ClassTable({ rows }: { rows: ClassSummary[] }) {
  const cell = "flex justify-between gap-4 py-1 before:shrink-0 before:text-muted before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:content-none";
  return (
    <table className="card block w-full text-left md:table">
      <thead className="hidden border-b border-line text-muted md:table-header-group">
        <tr>{["Course", "Group", "Campus", "Lecturers", "Students", "Results"].map((title) => <th key={title} scope="col" className="px-4 py-3 font-semibold">{title}</th>)}</tr>
      </thead>
      <tbody className="block divide-y divide-line md:table-row-group">
        {rows.map((row) => (
          <tr key={row.id} className="relative block p-4 hover:bg-crest-tint md:table-row md:p-0">
            <td className="block pb-1 md:table-cell md:px-4 md:py-3">
              {/* The link covers the whole row, so the row is one large target. */}
              <Link href={`/admin/classes?class=${row.id}`} className="text-link after:absolute after:inset-0">{row.course_code} {row.course_title}</Link>
              <span className="block text-muted">{formatTerm(row.term)}</span>
            </td>
            <td data-label="Group" className={cell}><span className="text-right md:text-left">{row.programme}, year {row.study_year}, group {row.section}</span></td>
            <td data-label="Campus" className={cell}>{row.campus}</td>
            <td data-label="Lecturers" className={cell}><Lecturers names={row.lecturers} /></td>
            <td data-label="Students" className={cell}>{row.student_count}</td>
            <td data-label="Results" className={cell}><ResultsBadge status={row.results_status} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
