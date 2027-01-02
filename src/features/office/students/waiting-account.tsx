"use client";

import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import type { StudentProfile } from "@/lib/data/types";

type Props = { student: StudentProfile; onSaved: () => Promise<void> };

/** Until an existing student signs in for the first time, the database gives the record a temporary owner. */
export const isWaiting = ({ user_id }: Pick<StudentProfile, "user_id">) => user_id.startsWith("pending:");

export function WaitingAccount({ student, onSaved }: Props) {
  const { db } = useSession();
  const [email, setEmail] = useState(student.email);
  return (
    <div className="space-y-3">
      <Notice title="Has not signed in yet"><p>The student must create an account with <strong className="break-all">{student.email}</strong>. Classes, marks and fees already work.</p></Notice>
      <details>
        <summary className="text-link min-h-11 py-2">Change the email address</summary>
        <ActionForm
          action={() => db.rpc("admin_change_student_email", { p_student_id: student.id, p_email: email })} onDone={onSaved}
          submitLabel="Save address" tone="secondary" disabled={!email.trim() || email.trim().toLowerCase() === student.email.toLowerCase()}
        >
          <TextField label="Email address" type="email" required hint="We email the new address how to sign in." value={email} onChange={(event) => setEmail(event.target.value)} />
        </ActionForm>
      </details>
    </div>
  );
}

/** Students with an application have the same form on their application page. */
export function CorrectStudentMatricule({ student, onSaved }: Props) {
  const { db } = useSession();
  const [number, setNumber] = useState(student.matricule);
  const [reason, setReason] = useState("");
  return (
    <details>
      <summary className="text-link min-h-11 py-2">Correct the matricule</summary>
      <ActionForm
        action={() => db.rpc("admin_correct_student_matricule", { p_student_id: student.id, p_matricule: number, p_reason: reason })} onDone={onSaved}
        submitLabel="Save new number" tone="secondary" disabled={!reason.trim() || number.trim().toUpperCase() === student.matricule}
      >
        <TextField label="Matricule" required value={number} onChange={(event) => setNumber(event.target.value)} />
        <TextField label="Reason" required hint="Kept in the record." value={reason} onChange={(event) => setReason(event.target.value)} />
      </ActionForm>
    </details>
  );
}
