import type { Metadata } from "next";
import { Suspense } from "react";
import { StudentsPage } from "@/features/office/students/students-page";
import { Loading } from "@/features/session/session";

export const metadata: Metadata = { title: "Students" };

export default function Page() {
  // The filters live in the address, which is known only in the browser.
  return <Suspense fallback={<Loading />}><StudentsPage /></Suspense>;
}
