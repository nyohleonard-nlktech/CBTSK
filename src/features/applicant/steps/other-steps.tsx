"use client";

import { useCallback } from "react";
import { useFormContext } from "react-hook-form";
import { CheckboxField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDateTime } from "@/lib/format";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "../application-context";
import { FormText, FormTextArea } from "../form-fields";
import { ministrySchema, pledgeSchema } from "../schemas";
import { errorFor, StepForm } from "../step-form";

export function MinistryStep() {
  const { db } = useSession();
  const areas = useQuery(useCallback(() => db.from("ministry_areas").select("id,name").eq("active", true).order("name"), [db]));
  if (areas.loading) return <Loading />;
  if (!areas.data) return <Notice tone="error"><p>The list could not be loaded. Reload the page to try again.</p></Notice>;
  return (
    <StepForm stepKey="ministerial_interest" schema={ministrySchema} defaults={{ areas: [], notes: "" }}>
      <MinistryAreas names={areas.data.map(({ name }) => name)} />
      <FormTextArea name="notes" label="Anything you want to add" optional />
    </StepForm>
  );
}

function MinistryAreas({ names }: { names: string[] }) {
  const { register, formState: { errors } } = useFormContext();
  const error = errorFor(errors, "areas");
  return (
    <fieldset aria-describedby={error ? "areas-error" : undefined}>
      <legend className="font-semibold">Where do you hope to serve? Choose all that apply.</legend>
      <div className="mt-2 grid sm:grid-cols-2">
        {names.map((name) => <CheckboxField key={name} label={name} value={name} {...register("areas")} />)}
      </div>
      {error && <p id="areas-error" className="font-semibold text-danger">{error}</p>}
    </fieldset>
  );
}

export function PledgeStep() {
  const { db } = useSession();
  const setting = useQuery(useCallback(() => db.from("portal_settings").select("value").eq("key", "pledge_text").maybeSingle(), [db]));
  if (setting.loading) return <Loading />;
  if (!setting.data?.value) {
    return <Notice tone="warning" title="The pledge is not published yet"><p>Carry on with the other sections. The wording will appear here once the seminary publishes it.</p></Notice>;
  }
  return (
    <StepForm stepKey="pledge" schema={pledgeSchema} defaults={{ agreed: false, signature: "" }}>
      <blockquote className="card whitespace-pre-wrap border-l-4 border-l-gold p-6 text-lg leading-relaxed">{setting.data.value}</blockquote>
      <PledgeAgreement />
      <FormText name="signature" label="Your full name, as your signature" autoComplete="name" />
    </StepForm>
  );
}

function PledgeAgreement() {
  const { register, formState: { errors } } = useFormContext();
  return <CheckboxField label="I have read this pledge and agree to it." error={errorFor(errors, "agreed")} {...register("agreed")} />;
}

export function ExamStep() {
  const { db } = useSession();
  const { application } = useApplication();
  const exam = useQuery(useCallback(
    () => db.from("entrance_exam_results").select("outcome,score,entrance_exam_sessions(name,starts_at,location)").eq("application_id", application.id).maybeSingle(),
    [db, application.id]));
  if (exam.loading) return <Loading />;
  if (exam.failed) return <Notice tone="error"><p>Your exam details could not be loaded. Reload the page to try again.</p></Notice>;
  if (!exam.data) {
    return <Notice title="No exam date yet"><p>The exam is written in person. The seminary will give you a date and place. They will show here, and we will email you.</p></Notice>;
  }
  const { outcome, score, entrance_exam_sessions: session } = exam.data;
  if (outcome === "exempt") return <Notice tone="success" title="You do not need to sit the exam"><p>The seminary has excused you from the entrance exam.</p></Notice>;
  const facts = [
    ["Exam", session?.name ?? "Entrance exam"], ["Date and time", formatDateTime(session?.starts_at)], ["Place", session?.location ?? "To be announced"],
    ["Result", outcome === "pending" ? "After the exam" : outcome === "absent" ? "You were absent. Contact the admissions office." : `${score} out of 100`],
  ];
  return (
    <dl className="card grid gap-6 p-6 sm:grid-cols-2">
      {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-semibold">{value}</dd></div>)}
    </dl>
  );
}
