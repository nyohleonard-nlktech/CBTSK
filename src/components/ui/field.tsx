import { useId, type ComponentProps, type ReactNode } from "react";

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Receives the attributes that tie the control to its label, hint and error. */
  children: (control: { id: string; className: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
  className?: string;
};

/** Label, hint, control and error message, always wired together the same way. */
export function Field({ label, hint, error, optional, children, className }: FieldProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={className}>
      <label htmlFor={id} className="block font-semibold">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="text-base text-muted">{hint}</p>}
      <div className="mt-1.5">
        {children({
          id, className: "control",
          ...(error ? { "aria-invalid": true as const } : {}),
          ...(describedBy ? { "aria-describedby": describedBy } : {}),
        })}
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 font-semibold text-danger">{error}</p>}
    </div>
  );
}

type Shared = { label: string; hint?: string; error?: string; optional?: boolean; fieldClassName?: string };

export function TextField({ label, hint, error, optional, fieldClassName, ...input }: Shared & ComponentProps<"input">) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={fieldClassName}>
      {(control) => <input type="text" {...input} {...control} />}
    </Field>
  );
}

export function TextAreaField({ label, hint, error, optional, fieldClassName, ...input }: Shared & ComponentProps<"textarea">) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={fieldClassName}>
      {(control) => <textarea rows={5} {...input} {...control} />}
    </Field>
  );
}

export type Option = { value: string; label: string };

export function SelectField({ label, hint, error, optional, fieldClassName, options, placeholder, ...input }:
  Shared & ComponentProps<"select"> & { options: Option[]; placeholder?: string }) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={fieldClassName}>
      {(control) => (
        <select {...input} {...control}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      )}
    </Field>
  );
}

export function CheckboxField({ label, error, ...input }: { label: ReactNode; error?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 items-start gap-3 py-2 leading-snug">
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-crest"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          {...input}
        />
        <span>{label}</span>
      </label>
      {error && <p id={id} className="font-semibold text-danger">{error}</p>}
    </div>
  );
}
