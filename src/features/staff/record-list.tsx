"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextAreaField, TextField, type Option } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";
import { ActionForm } from "./action-form";
import { PhotoField } from "./photo-field";

type FieldDefinition<Values> = {
  name: keyof Values & string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "checkbox" | "select" | "textarea" | "photo";
  hint?: string;
  optional?: boolean;
  options?: Option[];
  /** Shown but not changeable on an existing record, because other records depend on it. */
  fixedAfterAdding?: boolean;
};
type SaveResult = PromiseLike<{ error: { code?: string; message: string } | null }>;

type RecordListProps<Values extends object, Row extends { id: string }> = {
  title: string;
  /** "programme" gives "Add programme" and "Edit programme". */
  noun: string;
  description?: string;
  open?: boolean;
  load: () => PromiseLike<{ data: Row[] | null; error: unknown }>;
  fields: FieldDefinition<Values>[];
  blank: Values;
  /** Picks the form values out of a stored record. */
  toValues: (row: Row) => Values;
  describe: (row: Row) => { title: string; detail: string[] };
  /** The id is null for a new record. */
  save: (values: Values, id: string | null) => SaveResult;
  onSaved?: () => void;
};

/** A collapsible list of records that staff can add to and edit. */
export function RecordList<Values extends object, Row extends { id: string }>(props: RecordListProps<Values, Row>) {
  const { title, noun, description, open, load, fields, blank, toValues, describe, save, onSaved } = props;
  const records = useQuery(load);
  const [editing, setEditing] = useState<{ id: string | null; values: Values } | null>(null);
  const [savedMessage, setSavedMessage] = useState("");

  async function afterSaving() {
    setEditing(null);
    setSavedMessage("Saved.");
    await records.reload();
    onSaved?.();
  }

  return (
    <details className="card" open={open}>
      <summary className="p-5 font-display text-2xl sm:p-6">{title}{records.data && <span className="ml-2 font-sans text-lg text-muted">{records.data.length}</span>}</summary>
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        {description && <p className="max-w-prose text-muted">{description}</p>}
        {records.loading ? <Loading /> : !records.data ? <Notice tone="error"><p>This list could not be loaded.</p></Notice> : (
          <ul className="divide-y divide-line border-y border-line">
            {records.data.map((row) => {
              const { title: rowTitle, detail } = describe(row);
              return (
                <li key={row.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0"><p className="font-semibold">{rowTitle}</p><p className="text-muted">{detail.filter(Boolean).join(". ")}</p></div>
                  <Button tone="secondary" aria-label={`Edit ${rowTitle}`} onClick={() => setEditing({ id: row.id, values: toValues(row) })}>Edit</Button>
                </li>
              );
            })}
            {records.data.length === 0 && <li className="py-3 text-muted">Nothing added yet.</li>}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <Button tone="secondary" onClick={() => setEditing({ id: null, values: blank })}>Add {noun}</Button>
          <p role="status" className="text-success">{savedMessage}</p>
        </div>
        {editing && (
          <Modal title={`${editing.id ? "Edit" : "Add"} ${noun}`} onClose={() => setEditing(null)}>
            <RecordForm fields={fields} id={editing.id} initial={editing.values} save={save} onSaved={afterSaving} />
          </Modal>
        )}
      </div>
    </details>
  );
}

type RecordFormProps<Values> = {
  fields: FieldDefinition<Values>[];
  id: string | null;
  initial: Values;
  save: (values: Values, id: string | null) => SaveResult;
  onSaved: () => Promise<void>;
};

function RecordForm<Values extends object>({ fields, id, initial, save, onSaved }: RecordFormProps<Values>) {
  const [values, setValues] = useState(initial);
  const set = (name: string, value: unknown) => setValues((current) => ({ ...current, [name]: value }));

  return (
    <ActionForm action={() => save(values, id)} onDone={onSaved} submitLabel="Save">
      {fields.map(({ name, label, type = "text", hint, optional, options = [], fixedAfterAdding }) => {
        const value: unknown = values[name];
        const locked = Boolean(id && fixedAfterAdding);
        if (type === "checkbox") return <CheckboxField key={name} label={label} checked={Boolean(value)} onChange={(event) => set(name, event.target.checked)} />;
        if (type === "select") {
          return <SelectField key={name} label={label} hint={hint} required disabled={locked} placeholder={value ? undefined : "Choose one"} options={options} value={String(value)} onChange={(event) => set(name, event.target.value)} />;
        }
        if (type === "photo") return <PhotoField key={name} label={label} hint={hint} value={String(value ?? "")} onChange={(photoId) => set(name, photoId)} />;
        if (type === "textarea") {
          return <TextAreaField key={name} label={label} hint={hint} optional={optional} required={!optional} value={String(value ?? "")} onChange={(event) => set(name, event.target.value)} />;
        }
        return (
          <TextField
            key={name} label={label} type={type} hint={hint} optional={optional} required={!optional} readOnly={locked}
            min={type === "number" ? 1 : undefined} step={type === "number" ? 1 : undefined}
            value={String(value ?? "")}
            onChange={(event) => set(name, event.target.value)}
          />
        );
      })}
    </ActionForm>
  );
}
