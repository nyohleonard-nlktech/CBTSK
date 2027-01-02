"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ActionForm } from "@/features/staff/action-form";
import { useSession } from "@/features/session/session";
import type { RosterRow } from "@/lib/data/types";
import { classPath, type BasePath } from "./class-path";
import { scoreOf, type Test } from "./tests";
import { addUp, readNumber } from "./numbers";

type TestListProps = {
  classId: string;
  basePath: BasePath;
  tests: Test[];
  roster: RosterRow[];
  /** False when marks are locked: the tests can only be read. */
  open: boolean;
  onChanged: () => Promise<void>;
};

/** The tests and exams of a class, with how much each one counts. */
export function TestList({ classId, basePath, tests, roster, open, onChanged }: TestListProps) {
  const [editing, setEditing] = useState<Test | "new" | null>(null);
  const [deleting, setDeleting] = useState<Test | null>(null);
  const totalWeight = addUp(tests.map(({ weight }) => Number(weight)));

  return (
    <section aria-labelledby="tests" className="space-y-4">
      <div>
        <h2 id="tests" className="text-2xl">Tests and exams</h2>
        <p className="text-muted">The weights add up to {totalWeight} of 100 percent.</p>
      </div>
      {tests.length === 0 ? <p className="card p-8 text-center text-muted">{open ? "No tests yet. Add the first one, for example Test 1 or Final exam." : "No tests."}</p> : (
        <ul className="card divide-y divide-line">
          {tests.map((test) => (
            <li key={test.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="min-w-0">
                <h3 className="break-words font-sans font-semibold">{test.name}</h3>
                <p className="text-muted">Counts {Number(test.weight)} percent. Highest score {Number(test.max_score)}.</p>
                <p className="text-muted">{roster.filter((student) => scoreOf(test, student) !== null).length} of {roster.length} scores entered.</p>
              </div>
              {open && (
                <div className="flex flex-wrap gap-2">
                  {roster.length > 0 && <ButtonLink href={classPath(basePath, classId, { tab: "marks", test: test.id })} aria-label={`Enter scores for ${test.name}`}>Enter scores</ButtonLink>}
                  <Button tone="secondary" aria-label={`Edit ${test.name}`} onClick={() => setEditing(test)}>Edit</Button>
                  <Button tone="danger" aria-label={`Delete ${test.name}`} onClick={() => setDeleting(test)}>Delete</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && <Button tone="secondary" onClick={() => setEditing("new")}>Add a test</Button>}

      {editing && (
        <Modal title={editing === "new" ? "Add a test" : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <TestForm classId={classId} test={editing === "new" ? null : editing} onSaved={async () => { await onChanged(); setEditing(null); }} />
        </Modal>
      )}
      {deleting && <DeleteTest test={deleting} onClose={() => setDeleting(null)} onDeleted={onChanged} />}
    </section>
  );
}

function TestForm({ classId, test, onSaved }: { classId: string; test: Test | null; onSaved: () => Promise<void> }) {
  const { db } = useSession();
  const [name, setName] = useState(test?.name ?? "");
  const [weight, setWeight] = useState(test ? String(Number(test.weight)) : "");
  const [highest, setHighest] = useState(test ? String(Number(test.max_score)) : "");

  async function save() {
    const [weightNumber, highestNumber] = [readNumber(weight), readNumber(highest)];
    // Empty and unreadable numbers both count as false here, and so does 0.
    if (!weightNumber || !highestNumber) return { error: { code: "22023", message: "Write the weight and the highest score as numbers above 0, for example 30 or 12.5" } };
    return db.rpc("save_assessment", { p_offering_id: classId, p_assessment_id: test?.id ?? null, p_name: name, p_weight: weightNumber, p_max_score: highestNumber });
  }

  return (
    <ActionForm action={save} onDone={onSaved} submitLabel="Save test">
      <TextField label="Name" hint="For example Test 1 or Final exam" required value={name} onChange={(event) => setName(event.target.value)} />
      <TextField label="Weight in percent" hint="How much it counts in the total. All tests together make 100." inputMode="decimal" required value={weight} onChange={(event) => setWeight(event.target.value)} />
      <TextField label="Highest possible score" hint="For example 20" inputMode="decimal" required value={highest} onChange={(event) => setHighest(event.target.value)} />
    </ActionForm>
  );
}

function DeleteTest({ test, onClose, onDeleted }: { test: Test; onClose: () => void; onDeleted: () => Promise<void> }) {
  const { db } = useSession();
  const hasScores = test.grades.length > 0;
  return (
    <Modal title={`Delete ${test.name}?`} onClose={onClose}>
      {hasScores ? (
        <div className="space-y-4">
          <p>This test has scores. Open “Enter scores”, clear every score and save. Then you can delete the test.</p>
          <Button tone="secondary" onClick={onClose}>Close</Button>
        </div>
      ) : (
        <ActionForm
          action={() => db.rpc("delete_assessment", { p_assessment_id: test.id })}
          onDone={async () => { await onDeleted(); onClose(); }}
          submitLabel="Delete test" tone="danger"
          extraButtons={<Button tone="secondary" onClick={onClose}>Keep it</Button>}
        >
          <p>The test is removed from this class. It has no scores.</p>
        </ActionForm>
      )}
    </Modal>
  );
}
