import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/features/session/session";
import { ApplicationsPage } from "@/features/staff/applications-page";

export const metadata: Metadata = { title: "Applications" };

export default function Page() {
  // The filters live in the address, which is known only in the browser.
  return <Suspense fallback={<Loading />}><ApplicationsPage /></Suspense>;
}
