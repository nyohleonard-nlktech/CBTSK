import type { Metadata } from "next";
import { ResultsPage } from "@/features/student/results-page";

export const metadata: Metadata = { title: "Results" };

export default function Page() {
  return <ResultsPage />;
}
