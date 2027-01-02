import type { Metadata } from "next";
import { RequireSession } from "@/features/session/session";
import { StaffShell } from "@/features/staff/staff-shell";

export const metadata: Metadata = { title: { default: "Staff", template: "%s | CBTS staff" }, robots: { index: false } };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <RequireSession><StaffShell>{children}</StaffShell></RequireSession>;
}
