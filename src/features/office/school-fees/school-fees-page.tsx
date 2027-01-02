"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, type Option } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { StackedTable } from "@/features/office/students/stacked-table";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { useAccess } from "@/features/staff/staff-shell";
import type { AcademicYearRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate, formatMoney } from "@/lib/format";
import { FeeForm } from "./fee-form";
import { loadFees, type FeeSummary } from "./load-fees";

/** What students are asked to pay in one academic year. */
export function SchoolFeesPage() {
  const { db } = useSession();
  const years = useQuery(useCallback(() => db.from("academic_years").select("*").order("code", { ascending: false }), [db]));
  const programmes = useQuery(useCallback(() => db.from("programmes").select("id,name").order("name"), [db]));
  const [chosenYear, setChosenYear] = useState("");

  if (years.loading || programmes.loading) return <Loading />;
  if (!years.data || !programmes.data) return <Notice tone="error"><p>The school fees could not be loaded. Reload the page to try again.</p></Notice>;
  const activeYear = years.data.find(({ status }) => status === "active");
  const year = years.data.find(({ id }) => id === chosenYear) ?? activeYear;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">School fees</h1>
        <p className="mt-2 max-w-prose text-lg text-muted">Add a fee, then charge it to the students it is for. To record a payment, open the student under Students.</p>
      </div>
      {!activeYear && <NoActiveYear />}
      {years.data.length > 0 && (
        <SelectField
          label="Academic year" fieldClassName="max-w-sm" placeholder={year ? undefined : "Choose a year"}
          options={years.data.map(({ id, label }) => ({ value: id, label }))} value={year?.id ?? ""} onChange={(event) => setChosenYear(event.target.value)}
        />
      )}
      {year && <FeeList key={year.id} year={year} programmes={programmes.data.map(({ id, name }) => ({ value: id, label: name }))} />}
    </div>
  );
}

function NoActiveYear() {
  // Finance staff cannot open Academics.
  const { admissions } = useAccess();
  return (
    <Notice tone="warning" title="There is no active academic year">
      <p>Every school fee belongs to an academic year. {admissions
        ? <>Add one, or make one active, under <Link href="/admin/academics" className="text-link">Academics</Link>.</>
        : "Ask the registrar to add one, or make one active, under Academics."}</p>
    </Notice>
  );
}

const describeStudyYear = (fee: FeeSummary) => (fee.study_year ? `Year ${fee.study_year}` : "Every year");
const countStudents = (count: number) => `${count} ${count === 1 ? "student" : "students"}`;

type OpenForm = { type: "edit"; fee: FeeSummary | null } | { type: "charge"; fee: FeeSummary };

function FeeList({ year, programmes }: { year: AcademicYearRow; programmes: Option[] }) {
  const { db } = useSession();
  const fees = useQuery(useCallback(() => loadFees(db, year.id), [db, year.id]));
  const [open, setOpen] = useState<OpenForm | null>(null);
  const [message, setMessage] = useState("");

  if (fees.loading) return <Loading />;
  if (!fees.data) return <Notice tone="error"><p>The fees of this year could not be loaded. Reload the page to try again.</p></Notice>;
  const programmeOf = (fee: FeeSummary) => programmes.find(({ value }) => value === fee.programme_id)?.label ?? "Programme";

  function openForm(form: OpenForm) {
    setMessage("");
    setOpen(form);
  }
  async function finish(text: string) {
    setOpen(null);
    setMessage(text);
    await fees.reload();
  }

  return (
    <div className="space-y-4">
      <Button onClick={() => openForm({ type: "edit", fee: null })}>Add school fee</Button>
      {message && <Notice tone="success"><p>{message}</p></Notice>}
      {fees.data.length === 0 ? <p className="card p-8 text-center text-muted">No school fees for {year.label} yet.</p> : (
        <StackedTable
          label={`School fees of ${year.label}`} className="card" rows={fees.data} keyOf={(fee) => fee.id}
          columns={[
            { title: "Fee", show: (fee) => <><span className="font-semibold">{fee.label}</span><span className="block text-muted">{programmeOf(fee)}</span></> },
            { title: "Year of study", show: describeStudyYear },
            { title: "Amount", show: (fee) => formatMoney(Number(fee.amount_minor)) },
            { title: "Due date", show: (fee) => formatDate(fee.due_on) },
            { title: "Charged", show: (fee) => countStudents(fee.charged) },
            { title: "Came in", show: (fee) => formatMoney(fee.received) },
            {
              title: "Actions",
              show: (fee) => (
                <div className="flex flex-wrap justify-end gap-2 md:justify-start">
                  <Button tone="secondary" aria-label={`Edit ${fee.label}, ${programmeOf(fee)}, ${describeStudyYear(fee)}`} onClick={() => openForm({ type: "edit", fee })}>Edit</Button>
                  <Button tone="secondary" aria-label={`Charge students: ${fee.label}, ${programmeOf(fee)}, ${describeStudyYear(fee)}`} onClick={() => openForm({ type: "charge", fee })}>Charge students</Button>
                </div>
              ),
            },
          ]}
        />
      )}
      {open?.type === "edit" && (
        <Modal title={open.fee ? "Edit school fee" : "Add school fee"} onClose={() => setOpen(null)}>
          <FeeForm yearId={year.id} programmes={programmes} fee={open.fee} onDone={() => finish(open.fee ? "Saved." : "Fee added. Nobody is charged until you choose Charge students.")} />
        </Modal>
      )}
      {open?.type === "charge" && (
        <Modal title="Charge students?" onClose={() => setOpen(null)}>
          <ChargeForm fee={open.fee} programme={programmeOf(open.fee)} year={year} onDone={finish} />
        </Modal>
      )}
    </div>
  );
}

type ChargeFormProps = { fee: FeeSummary; programme: string; year: AcademicYearRow; onDone: (message: string) => Promise<void> };

function ChargeForm({ fee, programme, year, onDone }: ChargeFormProps) {
  const { db } = useSession();
  // Reports the result itself, because only this action knows how many students were charged.
  async function charge() {
    const result = await db.rpc("admin_charge_school_fee", { p_school_fee_id: fee.id });
    if (!result.error) {
      await onDone(result.data === 0
        ? `Nobody new was charged for ${fee.label}. Every active student in this group was charged before, or there are none yet.`
        : `${countStudents(result.data)} charged for ${fee.label}.`);
    }
    return result;
  }

  return (
    <ActionForm action={charge} onDone={() => undefined} submitLabel="Charge students">
      {year.status !== "active" && <Notice tone="warning"><p>{year.label} is not the active academic year. Check that you chose the right one.</p></Notice>}
      <p>{fee.label}, <strong>{formatMoney(Number(fee.amount_minor))}</strong>, for {year.label}.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>It is charged to every active student of {programme}, {fee.study_year ? `year ${fee.study_year}` : "in every year of study"}, who follows the school calendar of {year.label}.</li>
        <li>Each student who is charged gets an email.</li>
        <li>Nobody is charged twice. A student whose charge was cancelled is skipped.</li>
        <li>You can do this again later to charge newcomers.</li>
      </ul>
    </ActionForm>
  );
}
