"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionForm } from "@/features/staff/action-form";
import { useSession } from "@/features/session/session";
import type { RosterRow } from "@/lib/data/types";
import { scoreOf, type Test } from "./tests";
import { addUp } from "./numbers";

type SendResultsProps = { classId: string; tests: Test[]; roster: RosterRow[]; onSent: () => Promise<void> };

/** Hands the finished marks to the registrar, after which they are locked. */
export function SendResults({ classId, tests, roster, onSent }: SendResultsProps) {
  const { db } = useSession();
  const [confirming, setConfirming] = useState(false);
  const todo = whatIsMissing(tests, roster);

  return (
    <section aria-labelledby="send-results" className="card max-w-3xl space-y-4 p-5 sm:p-6">
      <h2 id="send-results" className="text-2xl">Finish the results</h2>
      {todo.length > 0 ? (
        <>
          <p>Before you can send the results to the registrar:</p>
          <ul className="list-disc space-y-1 pl-5">{todo.map((item) => <li key={item}>{item}</li>)}</ul>
        </>
      ) : <p>Every score is entered. Check the marks above, then send them.</p>}
      <Button disabled={todo.length > 0} onClick={() => setConfirming(true)}>Send results to the registrar</Button>
      {confirming && (
        <Modal title="Send these results?" onClose={() => setConfirming(false)}>
          <ActionForm
            action={() => db.rpc("submit_results", { p_offering_id: classId })}
            onDone={async () => { await onSent(); setConfirming(false); }}
            submitLabel="Send results"
            extraButtons={<Button tone="secondary" onClick={() => setConfirming(false)}>Not yet</Button>}
          >
            <p>After you send them, tests and scores are locked. Only the registrar can return them to you for a change.</p>
            <p>Students see their results when the registrar publishes them.</p>
          </ActionForm>
        </Modal>
      )}
    </section>
  );
}

/** The same rules that the database checks when results are sent. */
function whatIsMissing(tests: Test[], roster: RosterRow[]): string[] {
  const weight = addUp(tests.map((test) => Number(test.weight)));
  const missingScores = tests.flatMap((test) => roster.filter((student) => scoreOf(test, student) === null)).length;
  return [
    roster.length === 0 && "The office must add students to the class.",
    weight !== 100 && `The weights of the tests must add up to 100 percent. They are at ${weight}.`,
    missingScores > 0 && `Enter the ${missingScores} missing ${missingScores === 1 ? "score" : "scores"}. Write 0 for work that was not done.`,
  ].filter((item) => item !== false);
}
