"use client";

import { useCallback } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatCalendar, formatMoney } from "@/lib/format";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "../application-context";
import { FormSelect } from "../form-fields";
import { courseSchema } from "../schemas";
import { StepForm } from "../step-form";

export function CourseStep() {
  const { db } = useSession();
  const { application } = useApplication();
  const campuses = useQuery(useCallback(() => db.from("campuses").select("id,name").eq("active", true).order("name"), [db]));
  const programmes = useQuery(useCallback(() => db.from("programmes").select("id,name").eq("active", true).order("name"), [db]));

  const calendars = useQuery(useCallback(() => db.from("study_calendars").select("*").eq("open_to_applicants", true).order("created_at"), [db]));

  if (campuses.loading || programmes.loading || calendars.loading) return <Loading />;
  if (!campuses.data || !programmes.data || !calendars.data) {
    return <Notice tone="error"><p>The list of programmes could not be loaded. Reload the page to try again.</p></Notice>;
  }
  const asOptions = (rows: { id: string; name: string }[]) => rows.map(({ id, name }) => ({ value: id, label: name }));
  return (
    <StepForm stepKey="pick_course" schema={courseSchema} defaults={{ campus_id: "", programme_id: "", calendar_id: "" }}>
      <p>You are applying for <strong>{application.admission_cycles?.label}</strong>.</p>
      <FormSelect name="programme_id" label="Programme" placeholder="Choose a programme" options={asOptions(programmes.data)} />
      <ProgrammeDetails cycleId={application.cycle_id} />
      <FormSelect name="campus_id" label="Campus" placeholder="Choose a campus" options={asOptions(campuses.data)} />
      {calendars.data.length > 1 && (
        <FormSelect name="calendar_id" label="When do you want to study?" placeholder="Choose a study period" options={calendars.data.map((item) => ({ value: item.id, label: formatCalendar(item) }))} />
      )}
    </StepForm>
  );
}

/** Tells applicants early what the programme costs to apply for and whom to ask for a recommendation. */
function ProgrammeDetails({ cycleId }: { cycleId: string }) {
  const { db } = useSession();
  const { control } = useFormContext();
  const programmeId = useWatch({ control, name: "programme_id" });
  const fees = useQuery(useCallback(() => db.from("fee_schedules").select("programme_id,amount_minor").eq("cycle_id", cycleId).eq("fee_code", "application").eq("active", true), [db, cycleId]));
  const referees = useQuery(useCallback(
    () => db.from("programme_requirements").select("programme_id,label").eq("cycle_id", cycleId).eq("requirement_type", "referee").eq("active", true).order("label"), [db, cycleId]));

  const fee = fees.data?.find((item) => item.programme_id === programmeId);
  const needed = referees.data?.filter((item) => item.programme_id === programmeId).map(({ label }) => label) ?? [];
  if (!fee && needed.length === 0) return null;
  return (
    <Notice>
      {fee && <p>Application fee: {formatMoney(fee.amount_minor)}.</p>}
      {needed.length > 0 && <p>You need a recommendation from: {needed.join(", ")}.</p>}
    </Notice>
  );
}
