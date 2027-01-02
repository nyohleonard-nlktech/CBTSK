"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Workspace, type WorkspacePage } from "@/features/session/workspace";

/**
 * What the signed-in member of staff may do. The database enforces the same limits.
 *   finance only    the lists of applicants and students, and every fee
 *   admissions      also read applications, decide, plan classes and publish results
 *   administrator   also publish verses, change the pledge and give others access
 */
type Access = { admissions: boolean; administrator: boolean };
const AccessContext = createContext<Access>({ admissions: false, administrator: false });

export function useAccess(): Access {
  return useContext(AccessContext);
}

const accessOf = (roles: string[]): Access => ({
  admissions: roles.includes("registrar") || roles.includes("admin"),
  administrator: roles.includes("admin"),
});

const pages: (WorkspacePage & { admissionsOnly?: true })[] = [
  { href: "/admin/applications", label: "Applications" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/school-fees", label: "School fees" },
  { href: "/admin/registrations", label: "Registration", admissionsOnly: true },
  { href: "/admin/classes", label: "Classes", admissionsOnly: true },
  { href: "/admin/academics", label: "Academics", admissionsOnly: true },
  { href: "/admin/exams", label: "Entrance exams", admissionsOnly: true },
  { href: "/admin/website", label: "Website", admissionsOnly: true },
  { href: "/admin/quotes", label: "Verses", admissionsOnly: true },
  { href: "/admin/settings", label: "Settings", admissionsOnly: true },
  { href: "/admin/system", label: "System", admissionsOnly: true },
];

export function StaffShell({ children }: { children: ReactNode }) {
  return (
    <Workspace title="Office" roles={["registrar", "finance", "admin"]} pagesFor={(roles) => pages.filter((page) => !page.admissionsOnly || accessOf(roles).admissions)}>
      {(roles) => <AccessContext value={accessOf(roles)}>{children}</AccessContext>}
    </Workspace>
  );
}
