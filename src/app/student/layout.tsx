import type { Metadata } from "next";
import { RequireSession } from "@/features/session/session";
import { StudentShell } from "@/features/student/student-shell";

export const metadata: Metadata = { title: { default: "Student account", template: "%s | CBTS" }, robots: { index: false } };

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <RequireSession><StudentShell>{children}</StudentShell></RequireSession>;
}
