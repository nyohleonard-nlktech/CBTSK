"use client";

import { Printer } from "lucide-react";
import { useCallback } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { DocumentPaper } from "@/features/office/documents/document-paper";
import { Loading, useSession } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "./application-context";

export function useMyLetter() {
  const { db } = useSession();
  const { application } = useApplication();
  return useQuery(useCallback(() => db.from("issued_documents").select("*").eq("application_id", application.id).maybeSingle(), [db, application.id]));
}

/** On the overview: appears once the seminary has issued the letter. */
export function LetterNotice() {
  const letter = useMyLetter();
  if (!letter.data) return null;
  return <Notice tone="success" title="Your admission letter is ready"><ButtonLink href="/apply/letter" className="mt-2">Open your letter</ButtonLink></Notice>;
}

export function MyLetter() {
  const letter = useMyLetter();
  if (letter.loading) return <Loading label="Opening your letter…" />;
  if (!letter.data) {
    return (
      <div className="space-y-5">
        <h1 className="text-4xl">Admission letter</h1>
        {letter.failed ? <Notice tone="error"><p>Your letter could not be loaded. Reload the page to try again.</p></Notice>
          : <Notice><p>You do not have an admission letter now. We will email you when it is ready.</p></Notice>}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <Button className="no-print" onClick={() => window.print()}><Printer aria-hidden="true" className="size-5" />Print or save as PDF</Button>
      <DocumentPaper document={letter.data} />
    </div>
  );
}
