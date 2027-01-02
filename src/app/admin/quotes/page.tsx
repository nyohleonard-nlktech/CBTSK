import type { Metadata } from "next";
import { QuotesPage } from "@/features/staff/quotes-page";

export const metadata: Metadata = { title: "Verses and quotes" };

export default function Page() {
  return <QuotesPage />;
}
