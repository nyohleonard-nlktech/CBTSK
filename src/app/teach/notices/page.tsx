import type { Metadata } from "next";
import { Notices } from "@/features/shared/notices";

export const metadata: Metadata = { title: "Notices" };

export default function Page() {
  return <div className="space-y-6"><h1 className="text-4xl">Notices</h1><Notices /></div>;
}
