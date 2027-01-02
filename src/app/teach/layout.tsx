import type { Metadata } from "next";
import { RequireSession } from "@/features/session/session";
import { TeachingShell } from "@/features/teaching/teaching-shell";

export const metadata: Metadata = { title: { default: "Teaching", template: "%s | CBTS" }, robots: { index: false } };

export default function TeachingLayout({ children }: { children: React.ReactNode }) {
  return <RequireSession><TeachingShell>{children}</TeachingShell></RequireSession>;
}
