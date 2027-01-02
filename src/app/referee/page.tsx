import type { Metadata } from "next";
import { RefereeForm } from "@/features/referee/referee-form";

export const metadata: Metadata = { title: "Write a recommendation", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return <RefereeForm />;
}
