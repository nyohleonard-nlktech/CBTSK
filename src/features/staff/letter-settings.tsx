"use client";

import { useCallback, useState } from "react";
import { TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";
import { ActionForm } from "./action-form";
import { useAccess } from "./staff-shell";

const keys = ["letter_text", "letter_signatory_name", "letter_signatory_title", "transcript_signatory_name", "transcript_signatory_title", "transcript_note"] as const;
type Values = Record<(typeof keys)[number], string>;

/** The wording of admission letters, and who signs letters and transcripts. */
export function LetterSettings() {
  const { db } = useSession();
  const settings = useQuery(useCallback(() => db.from("portal_settings").select("key,value").in("key", [...keys]), [db]));
  if (settings.loading) return <Loading />;
  if (!settings.data) return <Notice tone="error"><p>The letter settings could not be loaded. Reload the page to try again.</p></Notice>;
  const saved = settings.data;
  return <LetterForm saved={Object.fromEntries(keys.map((key) => [key, saved.find((row) => row.key === key)?.value ?? ""])) as Values} />;
}

function LetterForm({ saved: loaded }: { saved: Values }) {
  const { db } = useSession();
  const { administrator } = useAccess();
  const [saved, setSaved] = useState(loaded);
  const [values, setValues] = useState(loaded);
  // The people who sign letters and transcripts, each with a position.
  const incomplete = [saved.letter_signatory_name, saved.letter_signatory_title, saved.transcript_signatory_name, saved.transcript_signatory_title].some((text) => !text.trim());
  const [startsOpen] = useState(incomplete);
  const field = (key: keyof Values) => ({ value: values[key], disabled: !administrator, onChange: (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value })) });

  async function save() {
    for (const key of keys) {
      const result = await db.from("portal_settings").update({ value: values[key].trim() }).eq("key", key);
      if (result.error) return result;
    }
    return { error: null };
  }

  return (
    <details className="card" open={startsOpen}>
      <summary className="p-5 font-display text-2xl sm:p-6">Letters and transcripts</summary>
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        {incomplete && <Notice tone="warning" title="Not ready to issue yet"><p>Add the people who sign, with their positions. Have the seminary approve the wording of the letter first.</p></Notice>}
        {!administrator && <Notice><p>Only an administrator can change these.</p></Notice>}
        <ActionForm action={save} onDone={() => setSaved(values)} submitLabel="Save letters and transcripts" disabled={!administrator}>
          <TextAreaField label="Admission letter" hint="These are filled in for each person: {name}, {programme}, {campus}, {calendar}, {intake} and {report_date}. “Dear” and the signature are added by themselves." rows={12} {...field("letter_text")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Who signs admission letters" {...field("letter_signatory_name")} />
            <TextField label="Position of the letter signer" {...field("letter_signatory_title")} />
            <TextField label="Who signs transcripts" {...field("transcript_signatory_name")} />
            <TextField label="Position of the transcript signer" {...field("transcript_signatory_title")} />
          </div>
          <TextAreaField label="Note at the end of each transcript" optional rows={3} {...field("transcript_note")} />
        </ActionForm>
      </div>
    </details>
  );
}
