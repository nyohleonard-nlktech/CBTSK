"use client";

import { useCallback, useState } from "react";
import { TextAreaField } from "@/components/ui/field";
import { libraryKinds } from "@/content/library";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { RecordList } from "@/features/staff/record-list";
import type { CalendarEventRow, LibraryItemRow, LibraryKind, NewsRow, PersonSection, SitePersonRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate } from "@/lib/format";
import { cameroonDate } from "@/lib/week";

const hidden = (published: boolean) => (published ? "" : "Hidden");
const refuse = (message: string) => ({ error: { code: "22023", message } });

/** Everything on the public website that staff change themselves. */
export function WebsitePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Website</h1>
        <p className="mt-2 max-w-prose text-lg text-muted">What visitors see on the Leadership, Faculty, News, Academic calendar and Library pages. A change shows on the website after about a minute.</p>
      </div>
      <People />
      <News />
      <Events />
      <LibraryText />
      <Library />
    </div>
  );
}

const sections: Record<PersonSection, string> = { leadership: "Leadership", faculty: "Faculty" };

function People() {
  const { db } = useSession();
  return (
    <RecordList
      title="Leadership and faculty" noun="person"
      description="Someone who leads and also teaches is added twice, once for each page. Ask people before you publish their photo."
      load={useCallback(() => db.from("site_people").select("*").order("section", { ascending: false }).order("position").order("name"), [db])}
      fields={[
        { name: "section", label: "Page", type: "select", options: Object.entries(sections).map(([value, label]) => ({ value, label })) },
        { name: "name", label: "Name", hint: "With the title, for example Rev. Dr" },
        { name: "role", label: "Position", hint: "For example Academic Dean, or Lecturer in Old Testament" },
        { name: "qualifications", label: "Qualifications", optional: true },
        { name: "bio", label: "About this person", type: "textarea", optional: true },
        { name: "photo_id", label: "Photo", type: "photo", hint: "JPG or PNG, taller than it is wide." },
        { name: "position", label: "Order on the page", type: "number", hint: "1 comes first." },
        { name: "published", label: "Show on the website", type: "checkbox" },
      ]}
      blank={{ section: "leadership" as PersonSection, name: "", role: "", qualifications: "", bio: "", photo_id: "", position: "10", published: true }}
      toValues={(row: SitePersonRow) => ({ section: row.section, name: row.name, role: row.role, qualifications: row.qualifications ?? "", bio: row.bio ?? "", photo_id: row.photo_id ?? "", position: String(row.position), published: row.published })}
      describe={(row) => ({ title: row.name, detail: [sections[row.section], row.role, hidden(row.published)] })}
      save={(values, id) => {
        const row = {
          section: values.section, name: values.name.trim(), role: values.role.trim(), qualifications: values.qualifications.trim() || null, bio: values.bio.trim() || null,
          photo_id: values.photo_id || null, position: Number(values.position), published: values.published,
        };
        return id ? db.from("site_people").update(row).eq("id", id) : db.from("site_people").insert(row);
      }}
    />
  );
}

/** "Graduation 2027!" becomes "graduation-2027". */
const slugOf = (title: string) => title.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-$/, "") || "news";

function News() {
  const { db } = useSession();
  return (
    <RecordList
      title="News" noun="news item"
      description="For the public. Messages for students and lecturers go under Academics, Notices."
      load={useCallback(() => db.from("news_posts").select("*").order("published_on", { ascending: false }), [db])}
      fields={[
        { name: "title", label: "Title" },
        { name: "summary", label: "Short summary", hint: "One or two sentences for the news list.", type: "textarea", optional: true },
        { name: "body", label: "Text", type: "textarea" },
        { name: "photo_id", label: "Photo", type: "photo", hint: "JPG or PNG." },
        { name: "published_on", label: "Date", type: "date", hint: "With a later date, it appears on that day." },
        { name: "published", label: "Show on the website", type: "checkbox" },
      ]}
      blank={{ title: "", summary: "", body: "", photo_id: "", published_on: cameroonDate(new Date()), published: true }}
      toValues={(row: NewsRow) => ({ title: row.title, summary: row.summary ?? "", body: row.body, photo_id: row.photo_id ?? "", published_on: row.published_on, published: row.published })}
      describe={(row) => ({ title: row.title, detail: [formatDate(row.published_on), hidden(row.published)] })}
      save={(values, id) => {
        const row = { title: values.title.trim(), summary: values.summary.trim() || null, body: values.body.trim(), photo_id: values.photo_id || null, published_on: values.published_on, published: values.published };
        // The address is made once, so a corrected title does not break links that people have shared.
        return id ? db.from("news_posts").update(row).eq("id", id) : db.from("news_posts").insert({ ...row, slug: `${slugOf(row.title)}-${Date.now().toString(36)}` });
      }}
    />
  );
}

function Events() {
  const { db } = useSession();
  const calendars = useQuery(useCallback(() => db.from("study_calendars").select("id,name").order("created_at"), [db]));
  const load = useCallback(() => db.from("calendar_events").select("*").order("starts_on", { ascending: false }), [db]);
  if (calendars.loading) return <Loading />;
  return (
    <RecordList
      title="Calendar events" noun="event" load={load}
      description="Matriculation, exams, holidays, graduation. Semester and registration dates come from Academics by themselves."
      fields={[
        { name: "title", label: "Event" },
        { name: "starts_on", label: "First day", type: "date" },
        { name: "ends_on", label: "Last day", type: "date", hint: "Leave empty for one day.", optional: true },
        { name: "calendar_id", label: "For", type: "select", options: [{ value: "all", label: "Everyone" }, ...(calendars.data ?? []).map(({ id, name }) => ({ value: id, label: `${name} students` }))] },
        { name: "note", label: "Details", type: "textarea", optional: true },
        { name: "published", label: "Show on the website", type: "checkbox" },
      ]}
      blank={{ title: "", starts_on: "", ends_on: "", calendar_id: "all", note: "", published: true }}
      toValues={(row: CalendarEventRow) => ({ title: row.title, starts_on: row.starts_on, ends_on: row.ends_on ?? "", calendar_id: row.calendar_id ?? "all", note: row.note ?? "", published: row.published })}
      describe={(row) => ({ title: row.title, detail: [formatDate(row.starts_on), row.ends_on ? `until ${formatDate(row.ends_on)}` : "", hidden(row.published)] })}
      save={async (values, id) => {
        if (values.ends_on && values.ends_on < values.starts_on) return refuse("The last day must not be before the first day");
        const row = { title: values.title.trim(), starts_on: values.starts_on, ends_on: values.ends_on || null, calendar_id: values.calendar_id === "all" ? null : values.calendar_id, note: values.note.trim() || null, published: values.published };
        return id ? db.from("calendar_events").update(row).eq("id", id) : db.from("calendar_events").insert(row);
      }}
    />
  );
}

function LibraryText() {
  const { db } = useSession();
  const setting = useQuery(useCallback(() => db.from("portal_settings").select("value").eq("key", "library_text").maybeSingle(), [db]));
  if (setting.loading) return <Loading />;
  return <LibraryTextForm saved={setting.data?.value ?? ""} />;
}

function LibraryTextForm({ saved }: { saved: string }) {
  const { db } = useSession();
  const [text, setText] = useState(saved);
  return (
    <details className="card">
      <summary className="p-5 font-display text-2xl sm:p-6">Library information</summary>
      <div className="px-5 pb-6 sm:px-6">
        <ActionForm action={() => db.from("portal_settings").update({ value: text.trim() }).eq("key", "library_text")} onDone={() => undefined} submitLabel="Save library information">
          <TextAreaField label="Text at the top of the Library page" hint="Opening hours, who may borrow and for how long." rows={6} value={text} onChange={(event) => setText(event.target.value)} />
        </ActionForm>
      </div>
    </details>
  );
}

function Library() {
  const { db } = useSession();
  return (
    <RecordList
      title="Library catalogue" noun="library item"
      description="Books, journals, theses and links to online resources. Visitors can search them."
      load={useCallback(() => db.from("library_items").select("*").order("title"), [db])}
      fields={[
        { name: "title", label: "Title" },
        { name: "author", label: "Author", optional: true },
        { name: "kind", label: "Type", type: "select", options: Object.entries(libraryKinds).map(([value, label]) => ({ value, label })) },
        { name: "location", label: "Shelf or call number", optional: true },
        { name: "url", label: "Web address", hint: "For online resources. It starts with https://", optional: true },
        { name: "published", label: "Show on the website", type: "checkbox" },
      ]}
      blank={{ title: "", author: "", kind: "book" as LibraryKind, location: "", url: "", published: true }}
      toValues={(row: LibraryItemRow) => ({ title: row.title, author: row.author ?? "", kind: row.kind, location: row.location ?? "", url: row.url ?? "", published: row.published })}
      describe={(row) => ({ title: row.title, detail: [row.author ?? "", libraryKinds[row.kind], hidden(row.published)] })}
      save={async (values, id) => {
        const url = values.url.trim();
        if (url && !/^https?:\/\//i.test(url)) return refuse("The web address must start with https://");
        const row = { title: values.title.trim(), author: values.author.trim() || null, kind: values.kind, location: values.location.trim() || null, url: url || null, published: values.published };
        return id ? db.from("library_items").update(row).eq("id", id) : db.from("library_items").insert(row);
      }}
    />
  );
}
