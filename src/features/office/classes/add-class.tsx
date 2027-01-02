"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { formatTerm, termNumbers } from "@/lib/format";
import type { Choices } from "./class-list";

type AddClassProps = {
  choices: Choices;
  year: Choices["years"][number];
  /** The filters of the list, as a first guess. */
  term: string;
  programmeId: string;
  onClose: () => void;
};

const studyYears = Array.from({ length: 8 }, (_, index) => ({ value: String(index + 1), label: `Year ${index + 1}` }));

export function AddClass({ choices, year, term, programmeId, onClose }: AddClassProps) {
  const router = useRouter();
  const { db } = useSession();
  const { courses, campuses } = choices;
  const programmes = choices.programmes.filter(({ active }) => active);
  const [values, setValues] = useState({
    course: "",
    programme: programmes.some(({ id }) => id === programmeId) ? programmeId : "",
    campus: campuses.length === 1 ? campuses[0].id : "",
    term: term || "1",
    studyYear: "1",
    section: "A",
  });
  const set = (change: Partial<typeof values>) => setValues((current) => ({ ...current, ...change }));

  async function create() {
    const result = await db.rpc("admin_create_class", {
      p_course_id: values.course, p_academic_year_id: year.id, p_programme_id: values.programme, p_campus_id: values.campus,
      p_term: values.term, p_study_year: Number(values.studyYear), p_section: values.section,
    });
    // Go on to the new class, where lecturers and students are added.
    if (!result.error) router.push(`/admin/classes?class=${result.data}`);
    return result;
  }

  return (
    <Modal title="Add class" onClose={onClose}>
      <ActionForm action={create} onDone={onClose} submitLabel="Add class" disabled={!values.section.trim()}>
        <p>Academic year: <strong>{year.label}</strong></p>
        <SelectField label="Course" required placeholder="Choose a course" options={courses.map(({ id, code, title }) => ({ value: id, label: `${code} ${title}` }))} value={values.course} onChange={(event) => set({ course: event.target.value })} />
        <SelectField label="Programme" required placeholder="Choose a programme" options={programmes.map(({ id, name }) => ({ value: id, label: name }))} value={values.programme} onChange={(event) => set({ programme: event.target.value })} />
        <SelectField label="Campus" required placeholder="Choose a campus" options={campuses.map(({ id, name }) => ({ value: id, label: name }))} value={values.campus} onChange={(event) => set({ campus: event.target.value })} />
        <SelectField label="Semester" options={termNumbers.map((value) => ({ value, label: formatTerm(value) }))} value={values.term} onChange={(event) => set({ term: event.target.value })} />
        <SelectField label="Year of study" options={studyYears} value={values.studyYear} onChange={(event) => set({ studyYear: event.target.value })} />
        <TextField label="Group letter" hint="Keep A, unless this course is taught to a second group." required maxLength={1} value={values.section} onChange={(event) => set({ section: event.target.value })} />
      </ActionForm>
    </Modal>
  );
}
