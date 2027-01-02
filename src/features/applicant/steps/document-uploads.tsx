"use client";

import { FileText, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/status-badge";
import { formatFileSize } from "@/lib/format";
import { callApi } from "@/lib/data/client";
import { shrinkImage } from "@/lib/data/shrink-image";
import type { DocumentRow } from "@/lib/data/types";
import { acceptedFileTypes, maximumUploadBytes } from "@/lib/upload-limits";
import { useApplication } from "../application-context";

type DocumentSlotProps = { kind: string; label: string; required: boolean; documents: DocumentRow[]; onChange: () => Promise<void> };

/** One requested document: its uploaded files, their review result, and a button to add a file. */
export function DocumentSlot({ kind, label, required, documents, onChange }: DocumentSlotProps) {
  const { application, editable } = useApplication();
  const inputId = useId();
  const [busy, setBusy] = useState<"" | "uploading" | "deleting">("");
  const [problem, setProblem] = useState("");
  const usable = documents.some((item) => item.review_status !== "rejected" && !isUnsafe(item));

  async function upload(chosen: File | undefined) {
    if (!chosen) return;
    if (!acceptedFileTypes.includes(chosen.type)) return setProblem("Choose a PDF, JPG or PNG file.");
    setProblem("");
    setBusy("uploading");
    const file = await shrinkImage(chosen);
    if (file.size > maximumUploadBytes) {
      setBusy("");
      return setProblem(`This file is ${formatFileSize(file.size)}. The limit is 4 MB.`);
    }
    const form = new FormData();
    form.set("applicationId", application.id);
    form.set("kind", kind);
    form.set("file", file);
    const { error } = await callApi("/api/documents", { body: form });
    if (error) setProblem(error);
    else await onChange();
    setBusy("");
  }

  async function remove(documentId: string) {
    setBusy("deleting");
    const { error } = await callApi(`/api/documents/${documentId}`, { method: "DELETE" });
    setProblem(error ?? "");
    if (!error) await onChange();
    setBusy("");
  }

  return (
    <li className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">{label}{!required && <span className="font-sans text-base text-muted"> (optional)</span>}</h2>
        {editable && (
          <label htmlFor={inputId} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line-strong px-4 font-semibold hover:border-crest hover:bg-crest-tint has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-crest">
            <Upload aria-hidden="true" className="size-5" />
            {busy === "uploading" ? "Uploading…" : usable ? "Add another file" : "Upload"}
            <input
              id={inputId}
              type="file"
              aria-label={`Upload ${label}`}
              className="sr-only"
              accept={acceptedFileTypes.join(",")}
              disabled={busy !== ""}
              onChange={(event) => {
                const { files } = event.target;
                void upload(files?.[0]);
                event.target.value = ""; // Lets the same file be chosen again after a problem.
              }}
            />
          </label>
        )}
      </div>
      {problem && <div className="mt-3"><Notice tone="error"><p>{problem}</p></Notice></div>}
      {documents.map((item) => (
        <div key={item.id} className="mt-3 rounded-control bg-wash p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <FileText aria-hidden="true" className="size-5 shrink-0 text-muted" />
            <a href={`/api/documents/${item.id}`} target="_blank" rel="noreferrer" className="text-link inline-flex min-h-11 items-center break-all">{item.original_filename}</a>
            <span className="text-muted">{formatFileSize(item.size_bytes)}</span>
            <span className="ml-auto flex items-center gap-2">
              <ReviewBadge document={item} />
              {editable && (
                <button type="button" aria-label={`Delete ${item.original_filename}`} disabled={busy !== ""} onClick={() => void remove(item.id)} className="grid size-11 place-items-center rounded-control text-danger hover:bg-danger-tint">
                  <Trash2 aria-hidden="true" className="size-5" />
                </button>
              )}
            </span>
          </div>
          {item.review_status === "rejected" && <p className="mt-1 font-semibold text-danger">Please replace this file: {item.review_note}</p>}
        </div>
      ))}
    </li>
  );
}

const isUnsafe = ({ scan_status }: Pick<DocumentRow, "scan_status">) => ["infected", "rejected"].includes(scan_status);

export function ReviewBadge({ document }: { document: Pick<DocumentRow, "review_status" | "scan_status"> }) {
  if (isUnsafe(document)) return <Badge tone="bad">Unsafe file</Badge>;
  return {
    pending: <Badge tone="active">Received</Badge>,
    accepted: <Badge tone="good">Accepted</Badge>,
    rejected: <Badge tone="bad">Rejected</Badge>,
  }[document.review_status];
}

/** Sections made of uploads have no fields, so they need only this button. */
export function CompleteButton({ busy, complete, problems, onClick }: { busy: boolean; complete: boolean; problems: string[]; onClick: () => void }) {
  if (complete && problems.length > 0) {
    return <Notice tone="warning" title="This section needs a file">{problems.map((problem) => <p key={problem}>{problem}</p>)}</Notice>;
  }
  if (complete) return <Notice tone="success"><p>This section is complete.</p></Notice>;
  return <Button busyLabel={busy && "Saving…"} onClick={onClick}>Save and continue</Button>;
}
