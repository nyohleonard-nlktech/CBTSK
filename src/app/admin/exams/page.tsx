import type { Metadata } from "next";
import { ExamsPage } from "@/features/staff/exams-page";

export const metadata: Metadata = { title: "Entrance exams" };

export default function Page() {
  return <ExamsPage />;
}
