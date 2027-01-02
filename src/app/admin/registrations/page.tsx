import type { Metadata } from "next";
import { RegistrationPage } from "@/features/office/registration/registration-page";

export const metadata: Metadata = { title: "Course registration" };

export default function Page() {
  return <RegistrationPage />;
}
