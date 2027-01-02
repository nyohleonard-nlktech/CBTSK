"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonTone } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { databaseMessage } from "@/lib/data/client";

type ActionFormProps = {
  /** Runs one database action and resolves to its result. */
  action: () => PromiseLike<{ error: { code?: string; message: string } | null }>;
  onDone: () => Promise<void> | void;
  submitLabel: string;
  successMessage?: string;
  tone?: ButtonTone;
  disabled?: boolean;
  children?: ReactNode;
  extraButtons?: ReactNode;
};

/** A small staff form: runs one action, shows what went wrong or what was saved. */
export function ActionForm({ action, onDone, submitLabel, successMessage = "Saved.", tone, disabled, children, extraButtons }: ActionFormProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const { error } = await action();
    if (!error) await onDone();
    setResult(error
      ? { ok: false, text: databaseMessage(error, "This could not be saved. Check your connection and access, then try again.") }
      : { ok: true, text: successMessage });
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      {result && <Notice tone={result.ok ? "success" : "error"}><p>{result.text}</p></Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" tone={tone} disabled={disabled} busyLabel={busy && "Saving…"}>{submitLabel}</Button>
        {extraButtons}
      </div>
    </form>
  );
}
