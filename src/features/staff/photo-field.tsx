"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { callApi } from "@/lib/data/client";
import { shrinkImage } from "@/lib/data/shrink-image";

type PhotoFieldProps = { label: string; hint?: string; value: string; onChange: (photoId: string) => void };

/** Uploads a photo for the public website at once, and keeps its id as the value. */
export function PhotoField({ label, hint, value, onChange }: PhotoFieldProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function upload(chosen: File | undefined) {
    if (!chosen) return;
    setBusy(true);
    const form = new FormData();
    form.set("file", await shrinkImage(chosen));
    const { data, error } = await callApi<{ id: string }>("/api/site/photos", { body: form });
    setProblem(error ?? "");
    if (error === null) onChange(data.id);
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <Field label={label} hint={hint} error={problem} optional>
        {(control) => <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={(event) => void upload(event.target.files?.[0])} {...control} />}
      </Field>
      {busy && <p role="status">Uploading…</p>}
      {value && (
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small preview of the uploaded photo */}
          <img src={`/api/site/photos/${value}`} alt="Chosen photo" className="size-24 rounded-control object-cover" />
          <Button tone="secondary" onClick={() => onChange("")}>Remove photo</Button>
        </div>
      )}
    </div>
  );
}
