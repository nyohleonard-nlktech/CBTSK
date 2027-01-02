"use client";

import { ButtonLink } from "@/components/ui/button";
import { WeekSchedule } from "@/features/shared/week-schedule";
import type { Lesson } from "@/lib/data/types";
import { classPath } from "./class-path";

const hasStarted = (lesson: Lesson) => Date.parse(lesson.starts_at) <= Date.now();

export function TeachingTimetable() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Timetable</h1>
        <p className="mt-2 text-lg text-muted">You can take attendance once a lesson has started.</p>
      </div>
      <WeekSchedule view="teaching"
        detail={(lesson) => [lesson.venue, lesson.campus, `${lesson.programme}, year ${lesson.study_year}, group ${lesson.section}`].filter(Boolean).join(". ")}
        actions={(lesson) => hasStarted(lesson) && <AttendanceLink lesson={lesson} />}
      />
    </div>
  );
}

function AttendanceLink({ lesson }: { lesson: Lesson }) {
  const label = lesson.attendance_session_id ? "Change attendance" : "Take attendance";
  return (
    <ButtonLink
      href={classPath("/teach", lesson.offering_id, { tab: "attendance", lesson: lesson.id })}
      tone={lesson.attendance_session_id ? "secondary" : "primary"}
      aria-label={`${label}, ${lesson.course_code}`}
    >
      {label}
    </ButtonLink>
  );
}
