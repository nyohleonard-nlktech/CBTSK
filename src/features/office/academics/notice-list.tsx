"use client";

import { useCallback, useState } from "react";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { formatDate } from "@/lib/format";
import type { Audience, NoticeRow } from "@/lib/data/types";
import { EditableList } from "./editable-list";

const audiences: Record<Audience, string> = { everyone: "Everyone", students: "Students", lecturers: "Lecturers" };
const statuses: Record<NoticeRow["status"], string> = { draft: "Draft", published: "Published", archived: "Archived" };
const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export function NoticeList() {
  const { db } = useSession();
  return (
    <EditableList
      title="Notices" noun="notice"
      description="Messages that people see on their own pages. Only published notices are shown. No email is sent."
      load={useCallback(() => db.from("announcements").select("*").order("created_at", { ascending: false }), [db])}
      describe={(notice) => ({
        title: notice.title,
        detail: `${statuses[notice.status]}. For: ${audiences[notice.audience].toLowerCase()}${notice.published_at ? `. First published ${formatDate(notice.published_at)}` : ""}`,
      })}
      renderForm={(notice, onDone) => <NoticeForm notice={notice} onDone={onDone} />}
    />
  );
}

function NoticeForm({ notice, onDone }: { notice: NoticeRow | null; onDone: (message: string) => Promise<void> }) {
  const { db } = useSession();
  const [title, setTitle] = useState(notice?.title ?? "");
  const [body, setBody] = useState(notice?.body ?? "");
  const [audience, setAudience] = useState<Audience>(notice?.audience ?? "everyone");
  const [status, setStatus] = useState<NoticeRow["status"]>(notice?.status ?? "draft");

  function save() {
    // The date is set once, so a later correction does not move the notice back to the top.
    const publishedAt = notice?.published_at ?? (status === "published" ? new Date().toISOString() : null);
    const row = { title: title.trim(), body: body.trim(), audience, status, published_at: publishedAt };
    return notice ? db.from("announcements").update(row).eq("id", notice.id) : db.from("announcements").insert(row);
  }

  return (
    <ActionForm action={save} onDone={() => onDone("Saved.")} submitLabel="Save" disabled={!title.trim() || !body.trim()}>
      <TextField label="Title" required value={title} onChange={(event) => setTitle(event.target.value)} />
      <TextAreaField label="Text" required rows={8} value={body} onChange={(event) => setBody(event.target.value)} />
      <SelectField label="Who sees it" options={optionsOf(audiences)} value={audience} onChange={(event) => setAudience(event.target.value as Audience)} />
      <SelectField label="Status" hint="Drafts and archived notices are seen only by the office." options={optionsOf(statuses)} value={status} onChange={(event) => setStatus(event.target.value as NoticeRow["status"])} />
    </ActionForm>
  );
}
