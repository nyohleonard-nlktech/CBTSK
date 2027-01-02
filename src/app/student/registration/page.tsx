import type { Metadata } from "next";
import { StudentRegistrationPage } from "@/features/student/registration-page";

export const metadata: Metadata = { title: "Course registration" };

export default function Page() {
  return <StudentRegistrationPage />;
}
