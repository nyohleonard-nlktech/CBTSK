"use client";

import { useCallback, useState } from "react";
import { CheckboxField, SelectField, type Option } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { useQuery } from "@/lib/data/use-query";
import { useGroupChoices } from "./add-student";
import { studyYearOptions } from "./student-status";

type Props = { onClose: () => void; onMoved: (message: string) => Promise<void> };

/** Moves the students of one group to the next year of study, usually at the start of an academic year. */
export function MoveUp({ onClose, onMoved }: Props) {
  const choices = useGroupChoices();
  return (
    <Modal title="Move a year group up" onClose={onClose}>
      {choices.loading ? <Loading /> : !choices.data ? <Notice tone="error"><p>The programmes could not be loaded. Close this and try again.</p></Notice>
        : <ChooseGroup {...choices.data} onMoved={onMoved} />}
    </Modal>
  );
}

function ChooseGroup({ programmes, campuses, calendars, onMoved }: { programmes: Option[]; campuses: Option[]; calendars: Option[] } & Pick<Props, "onMoved">) {
  const [programme, setProgramme] = useState("");
  const [campus, setCampus] = useState(campuses.length === 1 ? campuses[0].value : "");
  const [calendar, setCalendar] = useState(calendars.length === 1 ? calendars[0].value : "");
  const [year, setYear] = useState("");
  return (
    <div className="space-y-4">
      <SelectField label="Programme" placeholder="Choose a programme" options={programmes} value={programme} onChange={(event) => setProgramme(event.target.value)} />
      <SelectField label="Campus" placeholder="Choose a campus" options={campuses} value={campus} onChange={(event) => setCampus(event.target.value)} />
      {calendars.length > 1 && <SelectField label="School calendar" placeholder="Choose a calendar" options={calendars} value={calendar} onChange={(event) => setCalendar(event.target.value)} />}
      <SelectField label="Year they are in now" placeholder="Choose a year" options={studyYearOptions.slice(0, -1)} value={year} onChange={(event) => setYear(event.target.value)} />
      {programme && campus && calendar && year && <Group key={`${programme}${campus}${calendar}${year}`} programme={programme} campus={campus} calendar={calendar} year={Number(year)} onMoved={onMoved} />}
    </div>
  );
}

function Group({ programme, campus, calendar, year, onMoved }: { programme: string; campus: string; calendar: string; year: number } & Pick<Props, "onMoved">) {
  const { db } = useSession();
  const [staying, setStaying] = useState<string[]>([]);
  const students = useQuery(useCallback(
    () => db.from("students").select("id,matricule,user_profiles(display_name)").eq("programme_id", programme).eq("campus_id", campus).eq("calendar_id", calendar)
      .eq("study_year", year).eq("status", "active").order("matricule"), [db, programme, campus, calendar, year]));

  if (students.loading) return <Loading />;
  if (!students.data) return <Notice tone="error"><p>The students could not be loaded. Close this and try again.</p></Notice>;
  if (students.data.length === 0) return <p className="text-muted">No active student is in this group.</p>;

  const moving = students.data.filter(({ id }) => !staying.includes(id)).map(({ id }) => id);
  const toggle = (id: string) => setStaying((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  async function move() {
    const result = await db.rpc("admin_move_students_up", { p_student_ids: moving, p_from_year: year });
    if (!result.error) await onMoved(`${result.data} ${result.data === 1 ? "student" : "students"} moved to year ${year + 1}.`);
    return result;
  }

  return (
    <ActionForm action={move} onDone={() => undefined} submitLabel={`Move ${moving.length} to year ${year + 1}`} disabled={moving.length === 0}>
      <fieldset>
        <legend className="font-semibold">Clear the box of anyone who repeats the year.</legend>
        {students.data.map(({ id, matricule, user_profiles: person }) => (
          <CheckboxField key={id} checked={!staying.includes(id)} onChange={() => toggle(id)} label={<><strong>{person?.display_name}</strong> <span className="text-muted">{matricule}</span></>} />
        ))}
      </fieldset>
      <p className="text-muted">Add them to their new classes afterwards. For students who finish, open the student and change the status to Completed or Graduated.</p>
    </ActionForm>
  );
}
