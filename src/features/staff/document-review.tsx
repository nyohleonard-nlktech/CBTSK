"use client";

import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { ReviewBadge } from "@/features/applicant/steps/document-uploads";
import { useSession } from "@/features/session/session";
import { formatFileSize } from "@/lib/format";
import type { DocumentRow } from "@/lib/data/types";
import { ActionForm } from "./action-form";

export function DocumentReview({ document, onReviewed }: { document: DocumentRow & { label: string }; onReviewed: () => Promise<void> }) {
  const { db } = useSession();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { label } = document;

  const review = (status: "accepted" | "rejected", reason: string | null) =>
    db.rpc("admin_review_document", { p_document_id: document.id, p_review_status: status, p_note: reason });

  async function accept() {
    setBusy(true);
    const { error } = await review("accepted", null);
    setProblem(error ? "The review could not be saved. Try again." : "");
    if (!error) await onReviewed();
    setBusy(false);
  }

  return (
    <li className="py-4 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-semibold">{label}</p>
          <p className="break-all text-muted">{document.original_filename}, {formatFileSize(document.size_bytes)}</p>
        </div>
        <ReviewBadge document={document} />
        <div className="flex flex-wrap gap-2">
          <a href={`/api/documents/${document.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${label}`} className={buttonClass("secondary")}>Open</a>
          {document.review_status !== "accepted" && <Button tone="secondary" aria-label={`Accept ${label}`} busyLabel={busy && "Saving…"} onClick={accept}>Accept</Button>}
          {document.review_status !== "rejected" && <Button tone="danger" aria-label={`Reject ${label}`} onClick={() => setRejecting(true)}>Reject</Button>}
        </div>
      </div>
      {document.review_note && <p className="mt-2 text-danger">Reason given: {document.review_note}</p>}
      {problem && <div className="mt-3"><Notice tone="error"><p>{problem}</p></Notice></div>}
      {rejecting && (
        <Modal title={`Reject ${label.toLowerCase()}`} onClose={() => setRejecting(false)}>
          <ActionForm
            action={() => review("rejected", note)}
            onDone={async () => { setRejecting(false); await onReviewed(); }}
            submitLabel="Reject document" tone="danger" disabled={!note.trim()}
          >
            <TextField label="What should the applicant fix?" hint="The applicant sees this. If the application is already submitted, also return it so they can upload a new file." value={note} onChange={(event) => setNote(event.target.value)} />
          </ActionForm>
        </Modal>
      )}
    </li>
  );
}
