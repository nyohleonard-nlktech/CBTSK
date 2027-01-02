import type { Metadata } from "next";
import { TeachingTimetable } from "@/features/teaching/teaching-timetable";

export const metadata: Metadata = { title: "Timetable" };

export default function Page() {
  return <TeachingTimetable />;
}
