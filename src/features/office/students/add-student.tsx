"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { ActionForm } from "@/features/staff/action-form";
import { useQuery } from "@/lib/data/use-query";
import { formatCalendar } from "@/lib/format";
import { cameroonDate } from "@/lib/week";
import { studyYearOptions } from "./student-status";

/** Programmes and campuses that are in use, and the school calendars, as choices for a form. */
export function useGroupChoices() {
  const { db } = useSession();
  return useQuery(useCallback(async () => {
    const [programmes, campuses, calendars] = await Promise.all([
      db.from("programmes").select("id,name").eq("active", true).order("name"),
      db.from("campuses").select("id,name").eq("active", true).order("name"),
      db.from("study_calendars").select("*").order("created_at"),
    ]);
    if (!programmes.data || !campuses.data || !calendars.data) return { data: null, error: programmes.error ?? campuses.error ?? calendars.error };
    const asOptions = (rows: { id: string; name: string }[]) => rows.map(({ id, name }) => ({ value: id, label: name }));
    return {
      data: { programmes: asOptions(programmes.data), campuses: asOptions(campuses.data), calendars: calendars.data.map((item) => ({ value: item.id, label: formatCalendar(item) })) }, error: null,
    };
  }, [db]));
}

/** For students who joined before online applications. Everyone else is enrolled from an application. */
export function AddStudent({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { db } = useSession();
  const choices = useGroupChoices();
  const [values, setValues] = useState({ firstName: "", lastName: "", email: "", phone: "", matricule: "", programme: "", campus: "", calendar: "", studyYear: "1", joinedOn: "" });
  const field = (name: keyof typeof values) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) => setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  async function add() {
    const result = await db.rpc("admin_add_student", {
      p_first_name: values.firstName, p_last_name: values.lastName, p_email: values.email, p_phone: values.phone, p_matricule: values.matricule,
      p_programme_id: values.programme, p_campus_id: values.campus, p_study_year: Number(values.studyYear), p_enrolled_on: values.joinedOn, p_calendar_id: values.calendar || null,
    });
    if (!result.error) router.push(`/admin/students?student=${result.data}`);
    return result;
  }

  return (
    <Modal title="Add an existing student" onClose={onClose}>
      {choices.loading ? <Loading /> : !choices.data ? <Notice tone="error"><p>The programmes could not be loaded. Close this and try again.</p></Notice> : (
        <ActionForm action={add} onDone={onClose} submitLabel="Add student">
          <p>Only for someone who was a student before online applications. A new student applies online and is enrolled from the application.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="First name" required {...field("firstName")} />
            <TextField label="Last name" required {...field("lastName")} />
          </div>
          <TextField label="Email address" type="email" required hint="The student creates an account with this address, and then sees this record. We email them how." {...field("email")} />
          <TextField label="Phone number" type="tel" optional {...field("phone")} />
          <TextField label="Matricule" required hint="The number the student already has." {...field("matricule")} />
          <SelectField label="Programme" required placeholder="Choose a programme" options={choices.data.programmes} {...field("programme")} />
          <SelectField label="Campus" required placeholder="Choose a campus" options={choices.data.campuses} {...field("campus")} />
          {choices.data.calendars.length > 1 && <SelectField label="School calendar" required placeholder="Choose a calendar" options={choices.data.calendars} {...field("calendar")} />}
          <SelectField label="Year of study" hint="The year they are in now." options={studyYearOptions} {...field("studyYear")} />
          <TextField label="Joined on" type="date" required max={cameroonDate(new Date())} hint="The first day at the seminary. About right is enough." {...field("joinedOn")} />
        </ActionForm>
      )}
    </Modal>
  );
}
