import type { Metadata } from "next";
import { Suspense } from "react";
import { ClassesPage } from "@/features/office/classes/classes-page";
import { Loading } from "@/features/session/session";

export const metadata: Metadata = { title: "Classes" };

export default function Page() {
  // The filters and the open class live in the address, which is known only in the browser.
  return <Suspense fallback={<Loading />}><ClassesPage /></Suspense>;
}
