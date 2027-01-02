"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { errorFor } from "../step-form";

type EntryListProps = {
  name: string;
  /** "Referee" gives "Referee 1", "Remove referee 1" and "Add another referee". */
  noun: string;
  emptyEntry: Record<string, string>;
  children: (path: string) => ReactNode;
};

/** A repeatable group of fields. */
export function EntryList({ name, noun, emptyEntry, children }: EntryListProps) {
  const { control, formState: { errors } } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name });
  const listError = errorFor(errors, name);
  return (
    <div className="space-y-6">
      {fields.map((field, index) => (
        <fieldset key={field.id} className="card min-w-0 p-5">
          <legend className="float-left mb-4 font-display text-xl">{noun} {index + 1}</legend>
          {fields.length > 1 && (
            <button type="button" aria-label={`Remove ${noun.toLowerCase()} ${index + 1}`} onClick={() => remove(index)} className="float-right inline-flex min-h-11 items-center gap-2 rounded-control px-2 font-semibold text-danger hover:bg-danger-tint">
              <Trash2 aria-hidden="true" className="size-4" />Remove
            </button>
          )}
          <div className="clear-both grid gap-5 sm:grid-cols-2">{children(`${name}.${index}`)}</div>
        </fieldset>
      ))}
      {listError && <p className="font-semibold text-danger">{listError}</p>}
      <Button tone="secondary" onClick={() => append(emptyEntry)}><Plus aria-hidden="true" className="size-5" />Add another {noun.toLowerCase()}</Button>
    </div>
  );
}
