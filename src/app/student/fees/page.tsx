import type { Metadata } from "next";
import { FeesPage } from "@/features/student/fees-page";

export const metadata: Metadata = { title: "School fees" };

export default function Page() {
  return <FeesPage />;
}
