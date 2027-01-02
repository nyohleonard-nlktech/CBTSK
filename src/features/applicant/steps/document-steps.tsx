"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { seminary } from "@/content/site";
import { Loading, useSession } from "@/features/session/session";
import { databaseMessage } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "../application-context";
import { nextIncompleteStep, stepPath, type StepKey } from "../steps";
import { ChooseProgrammeFirst } from "./choose-programme-first";
import { CompleteButton, DocumentSlot } from "./document-uploads";

type Slot = { kind: string; label: string; required: boolean };

export function CredentialsStep() {
  const { application } = useApplication();
  if (!application.programme_id) return <ChooseProgrammeFirst reason="The list depends on your programme." />;
  return <Credentials programmeId={application.programme_id} />;
}

function Credentials({ programmeId }: { programmeId: string }) {
  const { db } = useSession();
  const { application, steps } = useApplication();
  const requirements = useQuery(useCallback(
    () => db.from("programme_requirements").select("code,label,required,configuration").eq("programme_id", programmeId).eq("cycle_id", application.cycle_id)
      .eq("requirement_type", "document").eq("active", true).order("label"), [db, programmeId, application.cycle_id]));

  if (requirements.loading) return <Loading />;
  if (!requirements.data) return <Notice tone="error"><p>The list of documents could not be loaded. Reload the page to try again.</p></Notice>;

  const marital = steps.find((step) => step.step_key === "marital_status")?.data as { status?: string } | undefined;
  const slots = requirements.data
    .filter((item) => !item.configuration.only_if_married || marital?.status === "Married")
    .map(({ code, label, required }) => ({ kind: code, label, required }));
  return <UploadSection stepKey="credential_uploads" slots={slots} />;
}

const medicalSlots: Slot[] = [{ kind: "medical_form", label: "Completed medical form", required: true }];

export function MedicalStep() {
  return (
    <div className="space-y-6">
      <Notice><p>Get the blank form from the Academic Office, or write to <a className="text-link" href={`mailto:${seminary.admissionsEmail}`}>{seminary.admissionsEmail}</a>. A doctor fills it in and signs it. Then upload it here.</p></Notice>
      <UploadSection stepKey="medical_clearance" slots={medicalSlots} />
    </div>
  );
}

function UploadSection({ stepKey, slots }: { stepKey: StepKey; slots: Slot[] }) {
  const router = useRouter();
  const { db } = useSession();
  const { application, editable, isComplete, problemsIn, refresh } = useApplication();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const documents = useQuery(useCallback(
    () => db.from("application_documents").select("*").eq("application_id", application.id).order("uploaded_at"),
    [db, application.id],
  ));

  async function onDocumentsChanged() {
    await Promise.all([documents.reload(), refresh()]);
  }

  async function complete() {
    setBusy(true);
    const { error } = await db.rpc("complete_application_step", { p_application_id: application.id, p_step_key: stepKey, p_data: {} });
    if (error) {
      setProblem(databaseMessage(error, "This section could not be saved. Try again."));
      setBusy(false);
      return;
    }
    await refresh();
    const next = nextIncompleteStep(stepKey, isComplete);
    router.push(next ? stepPath(next) : "/apply/dashboard");
  }

  if (documents.loading) return <Loading />;
  if (!documents.data) return <Notice tone="error"><p>Your documents could not be loaded. Reload the page to try again.</p></Notice>;
  return (
    <div className="space-y-6">
      <p className="text-muted">PDF, JPG or PNG, up to 4 MB each. Large photos are made smaller for you. A clear phone photo is fine if all four corners show.</p>
      {slots.length > 0 ? (
        <ul className="card divide-y divide-line">
          {slots.map((slot) => (
            <DocumentSlot key={slot.kind} {...slot} documents={documents.data?.filter((item) => item.kind === slot.kind) ?? []} onChange={onDocumentsChanged} />
          ))}
        </ul>
      ) : <Notice><p>The document list for this programme is not published yet. Carry on with the other sections.</p></Notice>}
      {problem && <Notice tone="error"><p>{problem}</p></Notice>}
      {editable && <CompleteButton busy={busy} complete={isComplete(stepKey)} problems={problemsIn(stepKey)} onClick={() => void complete()} />}
    </div>
  );
}
