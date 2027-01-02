"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { CheckboxField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { useQuery } from "@/lib/data/use-query";
import type { ClassPanelProps } from "./class-setup";

export function ClassLecturers({ summary, onChanged }: ClassPanelProps) {
  const { db } = useSession();
  const lecturers = useQuery(useCallback(() => db.rpc("admin_list_lecturers", undefined, { get: true }), [db]));
  const assigned = useQuery(useCallback(() => db.from("lecturer_assignments").select("lecturer_user_id").eq("offering_id", summary.id), [db, summary.id]));
  // Empty until someone ticks or clears a box.
  const [changed, setChanged] = useState<string[] | null>(null);

  if (lecturers.loading || assigned.loading) return <Loading />;
  if (!lecturers.data || !assigned.data) return <Notice tone="error"><p>The lecturers could not be loaded. Reload the page to try again.</p></Notice>;
  if (lecturers.data.length === 0) {
    return <p>Nobody has the lecturer role yet. An administrator gives it under <Link href="/admin/settings" className="text-link">Settings</Link>, Staff access.</p>;
  }

  const chosen = changed ?? assigned.data.map(({ lecturer_user_id }) => lecturer_user_id);
  const toggle = (userId: string) => setChanged(chosen.includes(userId) ? chosen.filter((id) => id !== userId) : [...chosen, userId]);

  return (
    <ActionForm
      action={() => db.rpc("admin_set_class_lecturers", { p_offering_id: summary.id, p_user_ids: chosen })}
      onDone={onChanged} submitLabel="Save lecturers"
    >
      <fieldset>
        <legend className="mb-2">Tick everyone who teaches this class. They can take attendance and enter marks.</legend>
        {lecturers.data.map(({ user_id, display_name, email }) => (
          <CheckboxField
            key={user_id} checked={chosen.includes(user_id)} onChange={() => toggle(user_id)}
            label={<span className="[overflow-wrap:anywhere]"><strong>{display_name}</strong> <span className="text-muted">{email}</span></span>}
          />
        ))}
      </fieldset>
    </ActionForm>
  );
}
