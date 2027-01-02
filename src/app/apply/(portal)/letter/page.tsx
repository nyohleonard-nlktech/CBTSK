import type { Metadata } from "next";
import { MyLetter } from "@/features/applicant/my-letter";

export const metadata: Metadata = { title: "Admission letter" };

export default function Page() {
  return <MyLetter />;
}
