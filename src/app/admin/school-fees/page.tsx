import type { Metadata } from "next";
import { SchoolFeesPage } from "@/features/office/school-fees/school-fees-page";

export const metadata: Metadata = { title: "School fees" };

export default function Page() {
  return <SchoolFeesPage />;
}
