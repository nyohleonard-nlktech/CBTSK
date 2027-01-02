"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice, type NoticeTone } from "@/components/ui/notice";
import { Badge } from "@/components/ui/status-badge";
import { quoteSource } from "@/features/applicant/daily-verse";
import { Loading, useSession } from "@/features/session/session";
import { humanize } from "@/lib/format";
import { databaseMessage, type DataClient } from "@/lib/data/client";
import type { QuoteRow, QuoteStatus } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { csvColumns, quoteCategories, quoteSchema, readQuoteCsv, type QuoteValues } from "./quote-schema";
import { useAccess } from "./staff-shell";

const blankQuote: QuoteValues = { text: "", author: "", source: "", translation: "KJV", category: "biblical", rights_note: "", status: "draft" };
const statusBadges = { draft: "neutral", approved: "good", archived: "attention" } as const;
const statusFilters: ("" | QuoteStatus)[] = ["", "approved", "draft", "archived"];

function saveQuote(db: DataClient, id: string | null, quote: QuoteValues) {
  const row = { ...quote, author: quote.author || null, translation: quote.translation || null };
  return id ? db.from("quotes").update(row).eq("id", id) : db.from("quotes").insert(row);
}

/** The verses and quotes that applicants see after signing in. */
export function QuotesPage() {
  const { db } = useSession();
  const quotes = useQuery(useCallback(() => db.from("quotes").select("*").order("updated_at", { ascending: false }), [db]));
  const [editing, setEditing] = useState<{ id: string | null; values: QuoteValues } | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | QuoteStatus>("");

  const visible = (quotes.data ?? []).filter((quote) =>
    (!status || quote.status === status) && `${quote.text} ${quote.author} ${quote.source}`.toLowerCase().includes(search.trim().toLowerCase()));

  function edit(quote: QuoteRow) {
    setEditing({ id: quote.id, values: { ...blankQuote, ...quote, author: quote.author ?? "", translation: quote.translation ?? "" } as QuoteValues });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-4xl">Verses and quotes</h1><p className="mt-2 text-lg text-muted">Applicants see one approved text each day.</p></div>
        <Button onClick={() => setEditing({ id: null, values: blankQuote })}>Add a text</Button>
      </div>
      <div className="flex flex-wrap gap-4">
        <TextField label="Search" type="search" fieldClassName="min-w-60 flex-1" value={search} onChange={(event) => setSearch(event.target.value)} />
        <SelectField label="Status" fieldClassName="w-44" value={status} onChange={(event) => setStatus(event.target.value as "" | QuoteStatus)} options={statusFilters.map((value) => ({ value, label: value ? humanize(value) : "All" }))} />
      </div>
      {quotes.loading ? <Loading /> : !quotes.data ? <Notice tone="error"><p>The list could not be loaded. Reload the page to try again.</p></Notice> : (
        <ul className="card divide-y divide-line">
          {visible.map((quote) => (
            <li key={quote.id} className="flex flex-wrap items-center gap-4 p-5">
              <div className="min-w-0 flex-1 basis-72"><p className="text-lg">{quote.text}</p><p className="mt-1 text-muted">{quoteSource(quote)}</p></div>
              <Badge tone={statusBadges[quote.status]}>{humanize(quote.status)}</Badge>
              <Button tone="secondary" aria-label={`Edit ${quote.source}`} onClick={() => edit(quote)}>Edit</Button>
            </li>
          ))}
          {visible.length === 0 && <li className="p-8 text-center text-muted">Nothing matches.</li>}
        </ul>
      )}
      <CsvImport onImported={quotes.reload} />
      {editing && (
        <Modal title={editing.id ? "Edit text" : "Add a text"} onClose={() => setEditing(null)}>
          <QuoteForm {...editing} onSaved={async () => { setEditing(null); await quotes.reload(); }} />
        </Modal>
      )}
    </div>
  );
}

function QuoteForm({ id, values, onSaved }: { id: string | null; values: QuoteValues; onSaved: () => Promise<void> }) {
  const { db } = useSession();
  const canApprove = useAccess().administrator;
  const [problem, setProblem] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(quoteSchema), defaultValues: values });

  async function save(quote: QuoteValues) {
    const { error } = await saveQuote(db, id, quote);
    if (error) setProblem(databaseMessage(error, "This could not be saved. Only an administrator can approve."));
    else await onSaved();
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
      {problem && <Notice tone="error"><p>{problem}</p></Notice>}
      <TextAreaField label="Text" rows={4} error={errors.text?.message} {...register("text")} />
      <TextField label="Source" hint="For example Psalm 119:105, or a book and page" error={errors.source?.message} {...register("source")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Category" options={quoteCategories.map((value) => ({ value, label: humanize(value) }))} {...register("category")} />
        <TextField label="Bible translation" optional error={errors.translation?.message} {...register("translation")} />
        <TextField label="Author" optional error={errors.author?.message} {...register("author")} />
      </div>
      <TextField label="Permission" optional hint="Why the seminary may publish this text" error={errors.rights_note?.message} {...register("rights_note")} />
      <SelectField label="Status" hint={canApprove ? undefined : "An administrator approves texts."} options={[
        { value: "draft", label: "Draft" }, ...(canApprove || values.status === "approved" ? [{ value: "approved", label: "Approved" }] : []), { value: "archived", label: "Archived" },
      ]} {...register("status")} />
      <Button type="submit" busyLabel={isSubmitting && "Saving…"}>Save</Button>
    </form>
  );
}

function CsvImport({ onImported }: { onImported: () => Promise<void> }) {
  const { db } = useSession();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: NoticeTone; title: string; lines: string[] } | null>(null);

  async function importFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const { quotes, problems } = readQuoteCsv(await file.text());
    if (problems.length) setResult({ tone: "error", title: "Nothing was imported. Fix the file and choose it again.", lines: problems });
    else {
      const refused: string[] = [];
      for (const quote of quotes) {
        const { error } = await saveQuote(db, null, quote);
        if (error) refused.push(`${quote.source}: ${databaseMessage(error, "you do not have permission to add this one.")}`);
      }
      setResult({ tone: refused.length ? "warning" : "success", title: `Imported ${quotes.length - refused.length} of ${quotes.length}.`, lines: refused });
      await onImported();
    }
    setBusy(false);
  }

  return (
    <details className="card">
      <summary className="p-5 font-semibold">Import many from a CSV file</summary>
      <div className="space-y-4 px-5 pb-5">
        <p className="text-muted">The first row must name these columns: {csvColumns.join(", ")}.</p>
        <TextField label="CSV file" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ""; }} />
        {result && <Notice tone={result.tone} title={result.title}>{result.lines.length > 0 && <ul className="list-disc pl-5">{result.lines.map((line) => <li key={line}>{line}</li>)}</ul>}</Notice>}
      </div>
    </details>
  );
}
