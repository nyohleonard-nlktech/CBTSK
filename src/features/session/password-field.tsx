"use client";

import { useState, type ComponentProps } from "react";
import { Field } from "@/components/ui/field";

type Props = ComponentProps<"input"> & { label: string; hint?: string; error?: string };

/** A password box that can show what was typed, which prevents mistakes on phone keyboards. */
export function PasswordField({ label, hint, error, ...input }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <div className="relative">
          <input type={visible ? "text" : "password"} {...input} {...control} className="control pr-20" />
          <button type="button" aria-pressed={visible} aria-label="Show password" onClick={() => setVisible((shown) => !shown)} className="absolute inset-y-0 right-0 min-w-16 rounded-control px-3 font-semibold text-crest">
            {visible ? "Hide" : "Show"}
          </button>
        </div>
      )}
    </Field>
  );
}
