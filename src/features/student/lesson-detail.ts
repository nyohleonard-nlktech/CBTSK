import type { Lesson } from "@/lib/data/types";

/** The room and lecturer of a lesson, for example "Room 2, Pastor Ngwa". */
export function roomAndLecturer({ venue, lecturers }: Lesson): string {
  return [venue ?? "Room not set", lecturers ?? "Lecturer not set"].join(", ");
}
