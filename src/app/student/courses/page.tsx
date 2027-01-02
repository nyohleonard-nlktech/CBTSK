import type { Metadata } from "next";
import { CoursesPage } from "@/features/student/courses-page";

export const metadata: Metadata = { title: "Courses" };

export default function Page() {
  return <CoursesPage />;
}
