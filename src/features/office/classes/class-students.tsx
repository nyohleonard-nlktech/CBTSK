"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { databaseMessage } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { countOf } from "./class-labels";
import type { ClassPanelProps } from "./class-setup";

export function ClassStudents({ summary, onChanged }: ClassPanelProps) {
  const { db } = useSession();
  const roster = useQuery(useCallback(() => db.rpc("class_roster", { p_offering_id: summary.id }, { get: true }), [db, summary.id]));
  const [toAdd, setToAdd] = useState("");
  const [toRemove, setToRemove] = useState("");

  if (summary.results_status !== "open") {
    return <p className="text-muted">{countOf(summary.student_count, "student")}. The class list is closed because the results are submitted. To change it, return the results to the lecturer first.</p>;
  }

  const refresh = async () => { await Promise.all([roster.reload(), onChanged()]); };
  const setStudent = (matricule: string, enrolled: boolean) =>
    db.rpc("admin_set_class_student", { p_offering_id: summary.id, p_matricule: matricule, p_enrolled: enrolled });

  return (
    <div className="space-y-6">
      <AddGroup summary={summary} onChanged={refresh} />
      <div className="border-t border-line pt-5">
        <ActionForm
          action={() => setStudent(toAdd, true)} onDone={async () => { setToAdd(""); await refresh(); }}
          submitLabel="Add student" successMessage="The student is in the class." tone="secondary" disabled={!toAdd.trim()}
        >
          <TextField label="Add one student" hint="Enter the matricule." autoComplete="off" value={toAdd} onChange={(event) => setToAdd(event.target.value)} />
        </ActionForm>
      </div>
      <div className="border-t border-line pt-5">
        {roster.loading ? <Loading /> : !roster.data ? <Notice tone="error"><p>The class list could not be loaded. Reload the page to try again.</p></Notice>
          : (
            <ActionForm
              action={() => setStudent(toRemove, false)} onDone={async () => { setToRemove(""); await refresh(); }}
              submitLabel="Remove student" successMessage="The student was removed from the class." tone="danger" disabled={!toRemove}
            >
              <SelectField
                label="Remove one student" hint="Their attendance and marks are kept, and come back if you add them again."
                placeholder={roster.data.length === 0 ? "No students in this class yet" : "Choose a student"}
                options={roster.data.map(({ matricule, display_name }) => ({ value: matricule, label: `${display_name}, ${matricule}` }))}
                value={toRemove} onChange={(event) => setToRemove(event.target.value)}
              />
            </ActionForm>
          )}
      </div>
    </div>
  );
}

function AddGroup({ summary, onChanged }: ClassPanelProps) {
  const { db } = useSession();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function addGroup() {
    setBusy(true);
    setResult(null);
    const { data: added, error } = await db.rpc("admin_fill_class", { p_offering_id: summary.id });
    if (error) {
      setResult({ ok: false, text: databaseMessage(error, "The students could not be added. Check your connection and try again.") });
    } else {
      setResult({ ok: true, text: added > 0 ? `${countOf(added, "student")} added.` : "Nobody new to add. Check the programme, campus and year of study on the student's page if someone is missing." });
      await onChanged();
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <p>Adds every active student of {summary.programme}, year {summary.study_year}, {summary.campus}, who follows the school calendar of {summary.academic_year}. Students you removed from this class before stay out.</p>
      <Button onClick={() => void addGroup()} busyLabel={busy && "Adding…"}>Add all students of this group</Button>
      {result && <Notice tone={result.ok ? "success" : "error"}><p>{result.text}</p></Notice>}
    </div>
  );
}
