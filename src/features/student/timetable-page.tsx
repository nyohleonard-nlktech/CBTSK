"use client";

import { WeekSchedule } from "@/features/shared/week-schedule";
import { roomAndLecturer } from "./lesson-detail";

export function TimetablePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Timetable</h1>
        <p className="mt-2 text-lg text-muted">Your lessons, week by week. Times are Cameroon time.</p>
      </div>
      <WeekSchedule view="attending" detail={roomAndLecturer} />
    </div>
  );
}
