"use client";

import type { ReactNode } from "react";
import { Workspace } from "@/features/session/workspace";

const pages = [
  { href: "/teach", label: "My classes" },
  { href: "/teach/timetable", label: "Timetable" },
  { href: "/teach/notices", label: "Notices" },
] as const;

export function TeachingShell({ children }: { children: ReactNode }) {
  return <Workspace title="Teaching" roles={["lecturer"]} pagesFor={() => [...pages]}>{() => children}</Workspace>;
}
