"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField, type Option } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDate, formatMoney } from "@/lib/format";
import type { FeeRow, IntakeRow, IntakeStatus, RequirementRow, RequirementType, StaffRole } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { ActionForm } from "./action-form";
import { LetterSettings } from "./letter-settings";
import { RecordList } from "./record-list";
import { useAccess } from "./staff-shell";

const hidden = (active: boolean) => (active ? "" : "Hidden from applicants");

/** The lists and rules behind the application. */
export function SettingsPage() {
  const { db } = useSession();
  const { administrator } = useAccess();
  const programmes = useQuery(useCallback(() => db.from("programmes").select("id,name").order("name"), [db]));
  const intakes = useQuery(useCallback(() => db.from("admission_cycles").select("*").order("code", { ascending: false }), [db]));
  const [chosenIntake, setChosenIntake] = useState("");

  if (programmes.loading || intakes.loading) return <Loading />;
  if (!programmes.data || !intakes.data) return <Notice tone="error"><p>The settings could not be loaded. Reload the page to try again.</p></Notice>;
  const intake = intakes.data.find(({ id }) => id === chosenIntake) ?? intakes.data.find(({ status }) => status === "open") ?? intakes.data[0];
  const programmeOptions = programmes.data.map(({ id, name }) => ({ value: id, label: name }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Settings</h1>
        <p className="mt-2 text-lg text-muted">What applicants can choose, what they must provide, and what they pay.</p>
      </div>
      <PortalRules />
      <LetterSettings />
      <Intakes onSaved={() => void intakes.reload()} />

      {intake && (
        <section aria-labelledby="intake-title" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 id="intake-title" className="text-2xl">Fees and requirements</h2><p className="text-muted">Each intake has its own, so a change never affects an earlier year.</p></div>
            <SelectField label="Intake" fieldClassName="w-full sm:w-72" options={intakes.data.map(({ id, label }) => ({ value: id, label }))} value={intake.id} onChange={(event) => setChosenIntake(event.target.value)} />
          </div>
          <Fees key={`fees-${intake.id}`} intakeId={intake.id} programmes={programmeOptions} />
          <Requirements key={`documents-${intake.id}`} type="document" intakeId={intake.id} programmes={programmeOptions} />
          <Requirements key={`referees-${intake.id}`} type="referee" intakeId={intake.id} programmes={programmeOptions} />
        </section>
      )}

      <section aria-labelledby="lists-title" className="space-y-4">
        <h2 id="lists-title" className="text-2xl">Lists</h2>
        <Programmes onSaved={() => void programmes.reload()} />
        <Campuses />
        <MinistryAreas />
      </section>
      {administrator && <StaffAccess />}
    </div>
  );
}

const intakeStatuses: Record<IntakeStatus, string> = {
  draft: "Not open yet", open: "Open for applications", closed: "Closed", archived: "Archived",
};

function Intakes({ onSaved }: { onSaved: () => void }) {
  const { db } = useSession();
  type Values = Pick<IntakeRow, "code" | "label" | "status"> & { starts_on: string; application_deadline: string };

  async function save({ starts_on, application_deadline, ...values }: Values, id: string | null) {
    const row = { ...values, starts_on: starts_on || null, application_deadline: application_deadline || null };
    if (id) return db.from("admission_cycles").update(row).eq("id", id);
    const added = await db.from("admission_cycles").insert(row).select("id").single();
    // A new intake starts with the fees and requirements of the one before it.
    return added.error ? added : db.rpc("admin_copy_intake_setup", { p_cycle_id: added.data.id });
  }

  return (
    <RecordList
      title="Intakes" noun="intake" open onSaved={onSaved} save={save}
      description="People can apply only while an intake is open and today is between its two dates. A new intake copies the fees and requirements of the last one."
      load={useCallback(() => db.from("admission_cycles").select("*").order("code", { ascending: false }), [db])}
      fields={[
        { name: "label", label: "Name", hint: "For example 2027/2028 Admissions" },
        { name: "code", label: "Code", hint: "For example 2027-2028", fixedAfterAdding: true },
        { name: "status", label: "Status", type: "select", options: Object.entries(intakeStatuses).map(([value, label]) => ({ value, label })) },
        { name: "starts_on", label: "Opens on", type: "date", optional: true },
        { name: "application_deadline", label: "Last day to apply", type: "date", optional: true },
      ]}
      blank={{ code: "", label: "", status: "draft", starts_on: "", application_deadline: "" } as Values}
      toValues={(row) => ({ code: row.code, label: row.label, status: row.status, starts_on: row.starts_on ?? "", application_deadline: row.application_deadline ?? "" })}
      describe={(row) => ({ title: row.label, detail: [intakeStatuses[row.status], row.application_deadline ? `Last day: ${formatDate(row.application_deadline)}` : "No last day set"] })}
    />
  );
}

type IntakeListProps = { intakeId: string; programmes: Option[] };
const nameOf = (programmes: Option[], id: string) => programmes.find(({ value }) => value === id)?.label ?? "Programme";

function Fees({ intakeId, programmes }: IntakeListProps) {
  const { db } = useSession();
  return (
    <RecordList
      title="Application fees" noun="fee"
      description="A change applies to people who have not started to pay."
      load={useCallback(() => db.from("fee_schedules").select("*").eq("cycle_id", intakeId).eq("fee_code", "application"), [db, intakeId])}
      fields={[
        { name: "programme_id", label: "Programme", type: "select", options: programmes, fixedAfterAdding: true },
        { name: "amount", label: "Amount in CFA", type: "number" },
        { name: "active", label: "In use", type: "checkbox" },
      ]}
      blank={{ programme_id: "", amount: "", active: true }}
      toValues={(row: FeeRow) => ({ programme_id: row.programme_id, amount: String(row.amount_minor), active: row.active })}
      describe={(row) => ({ title: nameOf(programmes, row.programme_id), detail: [formatMoney(row.amount_minor), row.active ? "" : "Not in use"] })}
      save={({ programme_id, amount, active }, id) => (id
        ? db.from("fee_schedules").update({ amount_minor: Number(amount), active }).eq("id", id)
        : db.from("fee_schedules").insert({ programme_id, cycle_id: intakeId, fee_code: "application", label: "Application fee", amount_minor: Number(amount), currency: "XAF", active }))}
    />
  );
}

/** "Birth certificate" becomes "birth_certificate", the fixed name that uploaded files are stored under. */
const toCode = (label: string) => label.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);

function Requirements({ type, intakeId, programmes }: IntakeListProps & { type: RequirementType }) {
  const { db } = useSession();
  const isDocument = type === "document";
  return (
    <RecordList
      title={isDocument ? "Documents to upload" : "Recommendations"} noun={isDocument ? "document" : "recommendation"}
      description={isDocument ? undefined : "Who has to recommend the applicant. To rename one, hide it and add a new one."}
      load={useCallback(() => db.from("programme_requirements").select("*").eq("cycle_id", intakeId).eq("requirement_type", type).order("programme_id").order("label"), [db, intakeId, type])}
      fields={[
        { name: "programme_id", label: "Programme", type: "select", options: programmes, fixedAfterAdding: true },
        { name: "label", label: isDocument ? "Document" : "Person", hint: isDocument ? "For example Birth certificate" : "For example Pastor", fixedAfterAdding: !isDocument },
        { name: "required", label: "Required", type: "checkbox" },
        ...(isDocument ? [{ name: "married", label: "Only for married applicants", type: "checkbox" } as const] : []),
        { name: "active", label: "Show to applicants", type: "checkbox" },
      ]}
      blank={{ programme_id: "", label: "", required: true, married: false, active: true }}
      toValues={(row: RequirementRow) => ({ programme_id: row.programme_id, label: row.label, required: row.required, married: Boolean(row.configuration.only_if_married), active: row.active })}
      describe={(row) => ({
        title: `${nameOf(programmes, row.programme_id)}: ${row.label}`,
        detail: [row.required ? "Required" : "Optional", row.configuration.only_if_married ? "Married applicants only" : "", hidden(row.active)],
      })}
      save={({ programme_id, label, required, married, active }, id) => {
        const row = { label: label.trim(), required, active, configuration: married ? { only_if_married: true } : {} };
        return id
          ? db.from("programme_requirements").update(row).eq("id", id)
          : db.from("programme_requirements").insert({ ...row, programme_id, cycle_id: intakeId, requirement_type: type, code: toCode(label) });
      }}
    />
  );
}

const levels = [["diploma", "Diploma"], ["undergraduate", "Bachelor"], ["postgraduate", "Master"], ["certificate", "Certificate"]].map(([value, label]) => ({ value, label }));

function Programmes({ onSaved }: { onSaved: () => void }) {
  const { db } = useSession();
  return (
    <RecordList
      title="Programmes" noun="programme" onSaved={onSaved}
      description="After you add a programme, give it a fee and requirements above."
      load={useCallback(() => db.from("programmes").select("*").order("name"), [db])}
      fields={[
        { name: "name", label: "Name" },
        { name: "code", label: "Code", hint: "For example DIP-TH" },
        { name: "qualification_level", label: "Level", type: "select", options: levels },
        { name: "active", label: "Show to applicants", type: "checkbox" },
      ]}
      blank={{ name: "", code: "", qualification_level: "", active: true }}
      toValues={({ name, code, qualification_level, active }) => ({ name, code, qualification_level, active })}
      describe={(row) => ({ title: row.name, detail: [row.code, hidden(row.active)] })}
      save={(values, id) => (id ? db.from("programmes").update(values).eq("id", id) : db.from("programmes").insert(values))}
    />
  );
}

function Campuses() {
  const { db } = useSession();
  return (
    <RecordList
      title="Campuses" noun="campus"
      load={useCallback(() => db.from("campuses").select("*").order("name"), [db])}
      fields={[
        { name: "name", label: "Name" },
        { name: "code", label: "Code", hint: "Becomes part of each matricule, for example KUM" },
        { name: "active", label: "Show to applicants", type: "checkbox" },
      ]}
      blank={{ name: "", code: "", active: true }}
      toValues={({ name, code, active }) => ({ name, code, active })}
      describe={(row) => ({ title: row.name, detail: [row.code, hidden(row.active)] })}
      save={(values, id) => (id ? db.from("campuses").update(values).eq("id", id) : db.from("campuses").insert(values))}
    />
  );
}

function MinistryAreas() {
  const { db } = useSession();
  return (
    <RecordList
      title="Ministry areas" noun="ministry area"
      load={useCallback(() => db.from("ministry_areas").select("*").order("name"), [db])}
      fields={[{ name: "name", label: "Name" }, { name: "active", label: "Show to applicants", type: "checkbox" }]}
      blank={{ name: "", active: true }}
      toValues={({ name, active }) => ({ name, active })}
      describe={(row) => ({ title: row.name, detail: [hidden(row.active)] })}
      save={(values, id) => (id ? db.from("ministry_areas").update(values).eq("id", id) : db.from("ministry_areas").insert(values))}
    />
  );
}

function PortalRules() {
  const { db } = useSession();
  const settings = useQuery(useCallback(() => db.from("portal_settings").select("key,value"), [db]));
  if (settings.loading) return <Loading />;
  if (!settings.data) return <Notice tone="error"><p>The pledge could not be loaded. Reload the page to try again.</p></Notice>;
  const valueOf = (key: string) => settings.data?.find((setting) => setting.key === key)?.value ?? "";
  return <PortalRulesForm pledge={valueOf("pledge_text")} examFirst={valueOf("exam_required_before_submission")} onSaved={settings.reload} />;
}

function PortalRulesForm({ pledge, examFirst, onSaved }: { pledge: string; examFirst: string; onSaved: () => Promise<void> }) {
  const { db } = useSession();
  const { administrator } = useAccess();
  const [pledgeText, setPledgeText] = useState(pledge);
  const [examRule, setExamRule] = useState(examFirst);

  const saveSetting = (key: string, value: string) => db.from("portal_settings").update({ value }).eq("key", key);
  async function save() {
    const first = await saveSetting("pledge_text", pledgeText.trim());
    return first.error ? first : saveSetting("exam_required_before_submission", examRule);
  }

  return (
    <section aria-labelledby="rules-title" className="card p-5 sm:p-6">
      <h2 id="rules-title" className="mb-4 text-2xl">Pledge and exam</h2>
      {!pledge && <div className="mb-4"><Notice tone="warning" title="Applicants cannot submit yet"><p>Add the approved pledge wording. Every application has to include a signed pledge.</p></Notice></div>}
      {!administrator && <div className="mb-4"><Notice><p>Only an administrator can change these.</p></Notice></div>}
      <ActionForm action={save} onDone={onSaved} submitLabel="Save pledge and exam rule" disabled={!administrator}>
        <TextAreaField label="Pledge" hint="Applicants read and sign exactly this text." rows={8} disabled={!administrator} value={pledgeText} onChange={(event) => setPledgeText(event.target.value)} />
        <SelectField
          label="When is the entrance exam?" disabled={!administrator} value={examRule} onChange={(event) => setExamRule(event.target.value)}
          options={[{ value: "false", label: "After the application is submitted" }, { value: "true", label: "Before the application can be submitted" }]}
        />
      </ActionForm>
    </section>
  );
}

const staffRoles: Record<StaffRole, string> = {
  registrar: "Registrar: admissions, classes and results",
  lecturer: "Lecturer: attendance and marks of their classes",
  finance: "Finance: application and school fees",
  admin: "Administrator: everything",
};

function StaffAccess() {
  const { db, user } = useSession();
  const staff = useQuery(useCallback(() => db.rpc("admin_list_staff", undefined, { get: true }), [db]));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("registrar");
  const [removing, setRemoving] = useState<{ email: string; display_name: string; role_code: StaffRole } | null>(null);

  return (
    <section aria-labelledby="staff-title" className="card space-y-5 p-5 sm:p-6">
      <h2 id="staff-title" className="text-2xl">Staff access</h2>
      {staff.loading && <Loading />}
      {staff.failed && <Notice tone="error"><p>The staff list could not be loaded. Reload the page to try again.</p></Notice>}
      <ul className="divide-y divide-line border-y border-line">
        {staff.data?.map((person) => (
          <li key={`${person.email}${person.role_code}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="font-semibold">{person.display_name}</p><p className="break-words text-muted">{person.email}. {staffRoles[person.role_code]}</p></div>
            {!(person.email === user.email && person.role_code === "admin") && (
              <Button tone="danger" aria-label={`Remove ${person.role_code} access from ${person.display_name}`} onClick={() => setRemoving(person)}>Remove</Button>
            )}
          </li>
        ))}
      </ul>
      {removing && (
        <Modal title="Remove access?" onClose={() => setRemoving(null)}>
          <ActionForm
            action={() => db.rpc("admin_set_staff_role", { p_email: removing.email, p_role: removing.role_code, p_enabled: false })}
            onDone={async () => { setRemoving(null); await staff.reload(); }}
            submitLabel="Remove access" tone="danger"
          >
            <p>{removing.display_name} will lose this role at once: {staffRoles[removing.role_code]}.</p>
          </ActionForm>
        </Modal>
      )}
      <ActionForm
        action={() => db.rpc("admin_set_staff_role", { p_email: email, p_role: role, p_enabled: true })}
        onDone={async () => { setEmail(""); await staff.reload(); }}
        submitLabel="Give access" successMessage="Access given."
      >
        <TextField label="Email address" type="email" required hint="The person first creates an account on the sign-in page." value={email} onChange={(event) => setEmail(event.target.value)} />
        <SelectField label="Role" options={Object.entries(staffRoles).map(([value, label]) => ({ value, label }))} value={role} onChange={(event) => setRole(event.target.value as StaffRole)} />
      </ActionForm>
    </section>
  );
}
