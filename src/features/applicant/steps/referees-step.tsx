"use client";

import { useCallback, useState } from "react";
import { Badge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { databaseMessage } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";
import { useApplication } from "../application-context";
import { FormSelect, FormText } from "../form-fields";
import { refereesSchema } from "../schemas";
import { StepForm } from "../step-form";
import { ChooseProgrammeFirst } from "./choose-programme-first";
import { EntryList } from "./entry-list";

const emptyReferee = { kind: "", name: "", email: "", phone: "" };

export function RefereesStep() {
  const { application } = useApplication();
  if (!application.programme_id) return <ChooseProgrammeFirst reason="The people you need depend on your programme." />;
  return <Referees programmeId={application.programme_id} />;
}

function Referees({ programmeId }: { programmeId: string }) {
  const { db } = useSession();
  const { application } = useApplication();
  const requirements = useQuery(useCallback(
    () => db.from("programme_requirements").select("label,required").eq("programme_id", programmeId).eq("cycle_id", application.cycle_id)
      .eq("requirement_type", "referee").eq("active", true).order("label"), [db, programmeId, application.cycle_id]));

  if (requirements.loading) return <Loading />;
  if (!requirements.data) return <Notice tone="error"><p>The list could not be loaded. Reload the page to try again.</p></Notice>;
  const required = requirements.data.filter((item) => item.required).map(({ label }) => label);
  const kinds = requirements.data.length ? requirements.data.map(({ label }) => label) : ["Referee"];
  return (
    <div className="space-y-8">
      <Replies />
      <StepForm
        stepKey="referees" schema={refereesSchema}
        defaults={{ referees: required.length ? required.map((kind) => ({ ...emptyReferee, kind })) : [emptyReferee] }}
      >
        <Notice>
          <p>{required.length > 0 && `Your programme needs: ${required.join(", ")}. `}Each person gets an email with a private link when you save. You cannot read what they write.</p>
        </Notice>
        <EntryList name="referees" noun="Referee" emptyEntry={emptyReferee}>
          {(path) => (
            <>
              <FormSelect name={`${path}.kind`} label="Who is this?" placeholder="Choose one" options={kinds.map((kind) => ({ value: kind, label: kind }))} />
              <FormText name={`${path}.name`} label="Full name" autoComplete="off" />
              <FormText name={`${path}.email`} label="Email address" type="email" autoComplete="off" />
              <FormText name={`${path}.phone`} label="Phone number" type="tel" autoComplete="off" />
            </>
          )}
        </EntryList>
      </StepForm>
    </div>
  );
}

/** Who has answered so far. */
function Replies() {
  const { db } = useSession();
  const { application, editable, isComplete } = useApplication();
  const saved = useQuery(useCallback(
    () => db.from("referees").select("id,relationship,full_name,invitation_status").eq("application_id", application.id).order("relationship"),
    [db, application.id]));
  if (!saved.data?.length || !isComplete("referees")) return null;
  return (
    <section aria-labelledby="replies-title" className="card p-5">
      <h2 id="replies-title" className="text-xl">Replies so far</h2>
      <ul className="mt-3 divide-y divide-line">
        {saved.data.map(({ id, relationship, full_name, invitation_status }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span>{full_name} <span className="text-muted">({relationship})</span></span>
            <Badge tone={invitation_status === "responded" ? "good" : "attention"}>{invitation_status === "responded" ? "Received" : "Waiting"}</Badge>
          </li>
        ))}
      </ul>
      {editable && saved.data.some((referee) => referee.invitation_status !== "responded") && <SendAgain />}
    </section>
  );
}

function SendAgain() {
  const { db } = useSession();
  const { application } = useApplication();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function send() {
    setBusy(true);
    const { data: count, error } = await db.rpc("resend_referee_requests", { p_application_id: application.id });
    if (error) setMessage(databaseMessage(error, "The requests could not be sent. Try again."));
    else setMessage(count ? `Sending ${count} new request${count === 1 ? "" : "s"}.` : "Everyone still has a working link. You can send a new one when it expires, after 14 days.");
    setBusy(false);
  }
  return (
    <div className="mt-3 space-y-3">
      <Button tone="secondary" busyLabel={busy && "Sending…"} onClick={send}>Send expired requests again</Button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
