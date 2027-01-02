import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Apply", template: "%s | CBTS application" },
  robots: { index: false },
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
