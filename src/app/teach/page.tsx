import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/features/session/session";
import { ClassesPage } from "@/features/teaching/classes-page";

export const metadata: Metadata = { title: "My classes" };

export default function Page() {
  // The open class is in the address, which is known only in the browser.
  return <Suspense fallback={<Loading />}><ClassesPage /></Suspense>;
}
