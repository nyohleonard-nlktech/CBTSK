import type { Metadata } from "next";
import { SavedQuotes } from "@/features/applicant/saved-quotes";

export const metadata: Metadata = { title: "Saved verses" };

export default function Page() {
  return <SavedQuotes />;
}
