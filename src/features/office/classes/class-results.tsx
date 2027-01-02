"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { countOf } from "./class-labels";
import type { ClassPanelProps } from "./class-setup";

/** The registrar checks submitted results, then publishes them or sends them back. */
export function ClassResults({ summary, onChanged }: ClassPanelProps) {
  const [open, setOpen] = useState<"publish" | "return" | null>(null);
  const afterChange = async () => { setOpen(null); await onChanged(); };
  const { results_status: status, results_note: note } = summary;

  if (status === "open") {
    return (
      <div className="space-y-4">
        <p>The lecturer has not submitted the results yet. You can publish them after that.</p>
        {note && <p className="whitespace-pre-wrap break-words border-l-4 border-gold pl-3"><span className="block text-muted">Your last note to the lecturer</span>{note}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p>
        {status === "submitted" ? "The lecturer has submitted the results. " : "The results are published. Students can see them. "}
        <Link href={`/admin/classes?class=${summary.id}&tab=marks`} className="text-link">Look at the marks</Link>
      </p>
      <div className="flex flex-wrap gap-3">
        {status === "submitted" && <Button onClick={() => setOpen("publish")}>Publish results</Button>}
        <Button tone="secondary" onClick={() => setOpen("return")}>Return to the lecturer</Button>
      </div>
      {open === "publish" && <PublishResults summary={summary} onClose={() => setOpen(null)} onChanged={afterChange} />}
      {open === "return" && <ReturnResults summary={summary} onClose={() => setOpen(null)} onChanged={afterChange} />}
    </div>
  );
}

type DialogProps = ClassPanelProps & { onClose: () => void };

function PublishResults({ summary, onClose, onChanged }: DialogProps) {
  const { db } = useSession();
  return (
    <Modal title="Publish results?" onClose={onClose}>
      <ActionForm action={() => db.rpc("admin_publish_results", { p_offering_id: summary.id })} onDone={onChanged} submitLabel="Publish results">
        <p>{countOf(summary.student_count, "student")} will see their result for {summary.course_code} {summary.course_title} and get an email about it.</p>
      </ActionForm>
    </Modal>
  );
}

function ReturnResults({ summary, onClose, onChanged }: DialogProps) {
  const { db } = useSession();
  const [note, setNote] = useState("");
  return (
    <Modal title="Return to the lecturer?" onClose={onClose}>
      <ActionForm
        action={() => db.rpc("admin_return_results", { p_offering_id: summary.id, p_note: note })}
        onDone={onChanged} submitLabel="Return to the lecturer" disabled={!note.trim()}
        tone={summary.results_status === "published" ? "danger" : "primary"}
      >
        <p>
          {summary.results_status === "published" && "Students stop seeing this result until you publish it again. "}
          The lecturer can change the marks and must submit them again.
        </p>
        <TextAreaField label="What must change?" hint="The lecturer sees this note on the class page." required value={note} onChange={(event) => setNote(event.target.value)} />
      </ActionForm>
    </Modal>
  );
}
