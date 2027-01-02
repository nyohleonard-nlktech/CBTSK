"use client";

import { useState } from "react";
import { SelectField, TextField, type Option } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { studyYearOptions } from "@/features/office/students/student-status";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { FeeSummary } from "./load-fees";

type FeeFormProps = {
  yearId: string;
  programmes: Option[];
  /** Null for a new fee. */
  fee: FeeSummary | null;
  onDone: () => Promise<void>;
};

/** Adds or changes a school fee. Adding one does not charge anybody yet. */
export function FeeForm({ yearId, programmes, fee, onDone }: FeeFormProps) {
  const { db } = useSession();
  const [programme, setProgramme] = useState(fee?.programme_id ?? "");
  const [studyYear, setStudyYear] = useState(fee?.study_year?.toString() ?? "");
  const [label, setLabel] = useState(fee?.label ?? "");
  const [amount, setAmount] = useState(fee?.amount_minor.toString() ?? "");
  const [dueOn, setDueOn] = useState(fee?.due_on ?? "");
  const locked = Boolean(fee?.everCharged);

  function save() {
    const details = { label: label.trim(), due_on: dueOn || null };
    if (fee && locked) return db.from("school_fees").update(details).eq("id", fee.id);
    const row = { ...details, programme_id: programme, study_year: studyYear ? Number(studyYear) : null, amount_minor: Number(amount) };
    return fee
      ? db.from("school_fees").update(row).eq("id", fee.id)
      : db.from("school_fees").insert({ ...row, academic_year_id: yearId });
  }

  return (
    <ActionForm action={save} onDone={onDone} submitLabel="Save" disabled={!label.trim()}>
      {locked && (
        <Notice title="This fee was already charged">
          <p>The programme, year of study and amount can no longer change, so that every student is asked for the same. A new name or due date counts only for students you charge from now on.</p>
        </Notice>
      )}
      <SelectField label="Programme" required disabled={locked} placeholder="Choose one" options={programmes} value={programme} onChange={(event) => setProgramme(event.target.value)} />
      <SelectField label="Year of study" disabled={locked} placeholder="Every year" options={studyYearOptions} value={studyYear} onChange={(event) => setStudyYear(event.target.value)} />
      <TextField label="Name" hint="Students see this, for example Tuition" required maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} />
      <TextField label="Amount in CFA" type="number" inputMode="numeric" required disabled={locked} min={100} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} />
      <TextField label="Due date" type="date" optional value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
    </ActionForm>
  );
}
