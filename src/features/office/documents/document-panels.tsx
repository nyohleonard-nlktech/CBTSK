"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/status-badge";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { ApplicationStatus, IssuedDocumentRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate } from "@/lib/format";
import { DocumentPaper } from "./document-paper";

/** One issued document on the screen, with a print button. */
export function DocumentView({ documentId, back }: { documentId: string; back: { href: string; label: string } }) {
  const { db } = useSession();
  const document = useQuery(useCallback(() => db.from("issued_documents").select("*").eq("id", documentId).maybeSingle(), [db, documentId]));
  if (document.loading) return <Loading label="Opening document…" />;
  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <Link href={back.href} className="text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft aria-hidden="true" className="size-5" />{back.label}</Link>
        {document.data && !document.data.revoked_at && <Button onClick={() => window.print()}><Printer aria-hidden="true" className="size-5" />Print or save as PDF</Button>}
      </div>
      {document.data ? <DocumentPaper document={document.data} /> : <Notice tone="error"><p>This document could not be opened. Reload the page to try again.</p></Notice>}
    </div>
  );
}

export function LetterPanel({ applicationId, status }: { applicationId: string; status: ApplicationStatus }) {
  const { db } = useSession();
  const letters = useQuery(useCallback(() => db.from("issued_documents").select("*").eq("application_id", applicationId).order("issued_at", { ascending: false }), [db, applicationId]));
  const [reportOn, setReportOn] = useState("");
  if (letters.loading) return <Loading />;
  if (!letters.data) return <p className="text-danger">The letter could not be loaded.</p>;
  const canIssue = ["admitted", "enrolled"].includes(status) && !letters.data.some((letter) => !letter.revoked_at);
  return (
    <div className="space-y-4">
      <DocumentList documents={letters.data} href={(id) => `/admin/applications?document=${id}`} onChanged={letters.reload} />
      {canIssue ? (
        <ActionForm action={() => db.rpc("admin_issue_letter", { p_application_id: applicationId, p_report_on: reportOn })} onDone={letters.reload} submitLabel="Issue admission letter" successMessage="The letter is ready." disabled={!reportOn}>
          <TextField label="Report to the seminary on" type="date" required hint="Printed in the letter. The applicant is emailed and can print it too." value={reportOn} onChange={(event) => setReportOn(event.target.value)} />
        </ActionForm>
      ) : letters.data.length === 0 && <p className="text-muted">You can issue a letter after this person is admitted.</p>}
    </div>
  );
}

export function TranscriptPanel({ studentId }: { studentId: string }) {
  const { db } = useSession();
  const transcripts = useQuery(useCallback(() => db.from("issued_documents").select("*").eq("student_id", studentId).order("issued_at", { ascending: false }), [db, studentId]));
  if (transcripts.loading) return <Loading />;
  if (!transcripts.data) return <p className="text-danger">The transcripts could not be loaded.</p>;
  return (
    <div className="space-y-4">
      <p className="text-muted">A transcript is a fixed copy of the results published today. Issue a new one after more results are published.</p>
      <DocumentList documents={transcripts.data} href={(id) => `/admin/students?document=${id}`} onChanged={transcripts.reload} />
      <ActionForm action={() => db.rpc("admin_issue_transcript", { p_student_id: studentId })} onDone={transcripts.reload} submitLabel="Issue transcript" successMessage="The transcript is ready. Open it to print." tone="secondary" />
    </div>
  );
}

function DocumentList({ documents, href, onChanged }: { documents: IssuedDocumentRow[]; href: (id: string) => string; onChanged: () => Promise<void> }) {
  if (documents.length === 0) return null;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {documents.map((document) => (
        <li key={document.id} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={href(document.id)} className="text-link inline-flex min-h-11 items-center">{document.number}</Link>
            {document.revoked_at ? <Badge tone="bad">Cancelled</Badge> : <Badge tone="good">Valid</Badge>}
          </div>
          <p className="text-muted">Issued {formatDate(document.issued_at)}{document.revoked_reason && `. Cancelled: ${document.revoked_reason}`}</p>
          {!document.revoked_at && <CancelDocument documentId={document.id} onChanged={onChanged} />}
        </li>
      ))}
    </ul>
  );
}

function CancelDocument({ documentId, onChanged }: { documentId: string; onChanged: () => Promise<void> }) {
  const { db } = useSession();
  const [reason, setReason] = useState("");
  return (
    <details>
      <summary className="text-link min-h-11 py-2">Cancel this document</summary>
      <ActionForm action={() => db.rpc("admin_revoke_document", { p_document_id: documentId, p_reason: reason })} onDone={onChanged} submitLabel="Cancel document" tone="danger" disabled={!reason.trim()}>
        <p>Anyone who checks its code will see that it is no longer valid. You cannot undo this.</p>
        <TextField label="Reason" required value={reason} onChange={(event) => setReason(event.target.value)} />
      </ActionForm>
    </details>
  );
}
