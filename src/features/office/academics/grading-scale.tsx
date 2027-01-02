"use client";

import { useCallback, useState } from "react";
import { CheckboxField, TextField } from "@/components/ui/field";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { GradeBandRow } from "@/lib/data/types";
import { EditableList } from "./editable-list";

/** "From 60 to just under 70": from this letter's lowest mark to the next one. The letters come highest first. */
function rangeOf(band: GradeBandRow, bands: GradeBandRow[]): string {
  const nextHigher = bands[bands.indexOf(band) - 1];
  return nextHigher ? `From ${Number(band.minimum)} to just under ${Number(nextHigher.minimum)}` : `From ${Number(band.minimum)} to 100`;
}

export function GradingScale() {
  const { db } = useSession();
  return (
    <EditableList
      title="Grading scale" noun="letter"
      description="Each letter applies from its lowest mark up to the next letter. Without a scale, results show marks out of 100 only. A change also applies to results that are already published."
      load={useCallback(() => db.from("grade_bands").select("*").order("minimum", { ascending: false }), [db])}
      describe={(band, bands) => ({
        title: band.letter,
        detail: `${rangeOf(band, bands)}. Points: ${Number(band.points)}. ${band.passed ? "Counts as passed" : "Does not count as passed"}`,
      })}
      renderForm={(band, onDone) => <LetterForm band={band} onDone={onDone} />}
    />
  );
}

function LetterForm({ band, onDone }: { band: GradeBandRow | null; onDone: (message: string) => Promise<void> }) {
  const { db } = useSession();
  const [letter, setLetter] = useState(band?.letter ?? "");
  const [minimum, setMinimum] = useState(band ? String(Number(band.minimum)) : "");
  const [points, setPoints] = useState(band ? String(Number(band.points)) : "");
  const [passed, setPassed] = useState(band?.passed ?? true);

  function save() {
    const row = { letter: letter.trim(), minimum: Number(minimum), points: Number(points), passed };
    return band ? db.from("grade_bands").update(row).eq("id", band.id) : db.from("grade_bands").insert(row);
  }

  return (
    <div className="space-y-4">
      <ActionForm action={save} onDone={() => onDone("Saved.")} submitLabel="Save" disabled={!letter.trim()}>
        <TextField label="Letter" required maxLength={5} value={letter} onChange={(event) => setLetter(event.target.value)} />
        <TextField label="Lowest mark" hint="Out of 100. Two letters cannot start at the same mark." type="number" required min={0} max={100} step="0.01" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
        <TextField label="Points" hint="Used for the grade point average" type="number" required min={0} max={10} step="0.01" value={points} onChange={(event) => setPoints(event.target.value)} />
        <CheckboxField label="Counts as passed" checked={passed} onChange={(event) => setPassed(event.target.checked)} />
      </ActionForm>
      {band && (
        <details className="border-t border-line pt-2">
          <summary className="text-link min-h-11 py-2">Remove this letter</summary>
          <ActionForm action={() => db.from("grade_bands").delete().eq("id", band.id)} onDone={() => onDone(`${band.letter} was removed.`)} submitLabel={`Remove ${band.letter}`} tone="danger">
            <p>Results with this letter will show the next lower letter, or no letter if there is none. The marks stay the same.</p>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
