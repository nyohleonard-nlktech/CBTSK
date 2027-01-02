"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatTime } from "@/lib/format";
import { addDays, cameroonDate, startOfWeek } from "@/lib/week";
import type { Lesson } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";

type WeekScheduleProps = {
  /** Only the lessons of one class. Without it: every lesson this person has to do with. */
  classId?: string;
  /** For people with two roles: only the lessons they teach, or only those they attend. */
  view?: "teaching" | "attending";
  /** The week to open with. Today's week if empty. */
  startAt?: Date;
  /** The line under the course, for example the lecturer or the room. */
  detail: (lesson: Lesson) => string;
  /** Buttons for one lesson. reload() fetches the week again. */
  actions?: (lesson: Lesson, reload: () => Promise<void>) => ReactNode;
};

const longDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** One week of lessons, grouped by day, with buttons to move between weeks. */
export function WeekSchedule({ classId, view, startAt, detail, actions }: WeekScheduleProps) {
  const { db } = useSession();
  const [monday, setMonday] = useState(() => startOfWeek(startAt ?? new Date()));
  const lessons = useQuery(useCallback(
    () => db.rpc("list_timetable", { p_from: monday.toISOString(), p_to: addDays(monday, 7).toISOString(), p_offering_id: classId, p_view: view }, { get: true }),
    [db, monday, classId, view]));
  const days = [...new Set(lessons.data?.map((lesson) => cameroonDate(lesson.starts_at)))];
  const today = cameroonDate(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button tone="secondary" aria-label="Week before" onClick={() => setMonday(addDays(monday, -7))}><ChevronLeft aria-hidden="true" className="size-5" /></Button>
        <p role="status" className="min-w-0 flex-1 text-center font-semibold sm:min-w-56 sm:flex-none">{longDay(cameroonDate(monday)).replace("Monday ", "")} to {longDay(cameroonDate(addDays(monday, 6))).replace("Sunday ", "")}</p>
        <Button tone="secondary" aria-label="Week after" onClick={() => setMonday(addDays(monday, 7))}><ChevronRight aria-hidden="true" className="size-5" /></Button>
        <Button tone="secondary" className="w-full sm:w-auto" onClick={() => setMonday(startOfWeek(new Date()))}>This week</Button>
      </div>
      {lessons.loading ? <Loading /> : !lessons.data ? <Notice tone="error"><p>The timetable could not be loaded. Reload the page to try again.</p></Notice>
        : days.length === 0 ? <p className="card p-8 text-center text-muted">No lessons this week.</p> : (
          <div className="space-y-4">
            {days.map((date) => (
              <section key={date} aria-label={longDay(date)} className="card overflow-hidden">
                <h3 className={`px-5 py-3 font-sans font-bold ${date === today ? "bg-crest text-white" : "bg-crest-tint"}`}>{longDay(date)}{date === today && " (today)"}</h3>
                <ul className="divide-y divide-line">
                  {lessons.data?.filter((lesson) => cameroonDate(lesson.starts_at) === date).map((lesson) => (
                    <li key={lesson.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
                      <p className="w-28 shrink-0 whitespace-nowrap font-semibold tabular-nums">{formatTime(lesson.starts_at)} to {formatTime(lesson.ends_at)}</p>
                      <div className="min-w-0 flex-1 basis-56"><p className="font-semibold">{lesson.course_code} {lesson.course_title}</p><p className="text-muted">{detail(lesson)}</p></div>
                      {actions && <div className="flex flex-wrap gap-2">{actions(lesson, lessons.reload)}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
    </div>
  );
}
