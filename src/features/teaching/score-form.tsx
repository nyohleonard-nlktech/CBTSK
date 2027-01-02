"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ActionForm } from "@/features/staff/action-form";
import { useSession } from "@/features/session/session";
import type { RosterRow } from "@/lib/data/types";
import type { BasePath } from "./class-path";
import { scoreOf, type Test } from "./tests";
import { readNumber } from "./numbers";
import { useLeaveWarning } from "./use-leave-warning";

type ScoreFormProps = { test: Test; roster: RosterRow[]; marksPath: BasePath; onSaved: () => Promise<void> };

/** The scores of the whole class in one test. An empty box means no score. */
export function ScoreForm({ test, roster, marksPath, onSaved }: ScoreFormProps) {
  const { db } = useSession();
  // Only what was typed since the page opened, by student id. Everyone else shows the saved score.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const highest = Number(test.max_score);

  const rows = roster.map((student) => {
    const saved = scoreOf(test, student);
    const text = typed[student.student_id] ?? (saved === null ? "" : String(saved));
    const score = readNumber(text);
    return { student, text, score, changed: score !== saved, error: scoreError(score, highest) };
  });
  const changed = rows.filter((row) => row.changed);
  const mistakes = rows.filter((row) => row.error);
  useLeaveWarning(changed.length > 0);

  async function save() {
    if (mistakes.length > 0) {
      return { error: { code: "22023", message: `Nothing is saved yet. Correct the score of: ${mistakes.map(({ student }) => student.display_name).join(", ")}` } };
    }
    return db.rpc("save_scores", { p_assessment_id: test.id, p_scores: Object.fromEntries(changed.map(({ student, score }) => [student.student_id, score])) });
  }

  return (
    <section aria-labelledby="scores-title" className="max-w-3xl space-y-6">
      <div>
        <h2 id="scores-title" className="text-2xl">Scores for {test.name}</h2>
        <p className="text-muted">Each score is from 0 to {highest}. Decimals such as 14.5 are fine. Write 0 for work that was not done. Leave a box empty if there is no score yet.</p>
      </div>
      <ActionForm
        action={save} onDone={onSaved} submitLabel="Save scores" successMessage="Scores saved." disabled={changed.length === 0}
        extraButtons={<ButtonLink href={marksPath} tone="secondary">Back to marks</ButtonLink>}
      >
        <ul className="card divide-y divide-line">
          {rows.map(({ student, text, error }) => (
            <li key={student.student_id} className="p-4">
              <TextField
                label={student.display_name} hint={student.matricule} error={error}
                inputMode="decimal" autoComplete="off" value={text}
                onChange={(event) => setTyped((current) => ({ ...current, [student.student_id]: event.target.value }))}
              />
            </li>
          ))}
        </ul>
        <p role="status">{changed.length === 0 ? "Everything is saved." : `${changed.length} ${changed.length === 1 ? "score is" : "scores are"} not saved yet.`}</p>
      </ActionForm>
    </section>
  );
}

function scoreError(score: number | null, highest: number): string | undefined {
  if (score === null) return undefined;
  if (Number.isNaN(score)) return "Write a number with at most two decimals, for example 14.5.";
  if (score > highest) return `The highest score is ${highest}.`;
}
