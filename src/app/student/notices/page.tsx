import type { Metadata } from "next";
import { NoticesPage } from "@/features/student/notices-page";

export const metadata: Metadata = { title: "Notices" };

export default function Page() {
  return <NoticesPage />;
}
