"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";

type EditableListProps<Row> = {
  title: string;
  /** "notice" gives "Add notice" and "Edit notice". */
  noun: string;
  description: string;
  load: () => PromiseLike<{ data: Row[] | null; error: unknown }>;
  describe: (row: Row, all: Row[]) => { title: string; detail: string };
  /** The form in the dialog. The row is null for a new record. Call onDone after a change. */
  renderForm: (row: Row | null, onDone: (message: string) => Promise<void>) => ReactNode;
};

/** Looks like RecordList, for records that need a form of their own. */
export function EditableList<Row extends { id: string }>({ title, noun, description, load, describe, renderForm }: EditableListProps<Row>) {
  const records = useQuery(load);
  const [editing, setEditing] = useState<{ row: Row | null } | null>(null);
  const [message, setMessage] = useState("");

  async function onDone(text: string) {
    setEditing(null);
    setMessage(text);
    await records.reload();
  }

  return (
    <details className="card">
      <summary className="p-5 font-display text-2xl sm:p-6">{title}{records.data && <span className="ml-2 font-sans text-lg text-muted">{records.data.length}</span>}</summary>
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        <p className="max-w-prose text-muted">{description}</p>
        {records.loading ? <Loading /> : !records.data ? <Notice tone="error"><p>This list could not be loaded. Reload the page to try again.</p></Notice> : (
          <ul className="divide-y divide-line border-y border-line">
            {records.data.map((row, _index, all) => {
              const { title: rowTitle, detail } = describe(row, all);
              return (
                <li key={row.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0 break-words"><p className="font-semibold">{rowTitle}</p><p className="text-muted">{detail}</p></div>
                  <Button tone="secondary" aria-label={`Edit ${rowTitle}`} onClick={() => setEditing({ row })}>Edit</Button>
                </li>
              );
            })}
            {records.data.length === 0 && <li className="py-3 text-muted">Nothing added yet.</li>}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <Button tone="secondary" onClick={() => setEditing({ row: null })}>Add {noun}</Button>
          <p role="status" className="text-success">{message}</p>
        </div>
        {editing && <Modal title={`${editing.row ? "Edit" : "Add"} ${noun}`} onClose={() => setEditing(null)}>{renderForm(editing.row, onDone)}</Modal>}
      </div>
    </details>
  );
}
