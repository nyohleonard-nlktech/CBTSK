"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { Loading, LoadProblem, useSession } from "@/features/session/session";
import { Workspace } from "@/features/session/workspace";
import type { StudentProfile } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";

type StudentContextValue = { student: StudentProfile; refresh: () => Promise<void> };
const StudentContext = createContext<StudentContextValue | null>(null);

/** The signed-in student's own record. Use it only on pages under /student. */
export function useStudent(): StudentContextValue {
  const value = useContext(StudentContext);
  if (!value) throw new Error("useStudent needs <StudentShell> above it.");
  return value;
}

const pages = [
  { href: "/student", label: "Overview" },
  { href: "/student/timetable", label: "Timetable" },
  { href: "/student/registration", label: "Register" },
  { href: "/student/courses", label: "Courses" },
  { href: "/student/results", label: "Results" },
  { href: "/student/fees", label: "School fees" },
  { href: "/student/notices", label: "Notices" },
] as const;

export function StudentShell({ children }: { children: ReactNode }) {
  return <Workspace title="Student account" roles={["student"]} pagesFor={() => [...pages]}>{() => <LoadStudent>{children}</LoadStudent>}</Workspace>;
}

function LoadStudent({ children }: { children: ReactNode }) {
  const { db } = useSession();
  const profile = useQuery(useCallback(() => db.rpc("student_profile", {}, { get: true }), [db]));
  if (profile.loading) return <Loading label="Opening your account…" />;
  const student = profile.data?.[0];
  if (!student) return <LoadProblem title="Your student record could not be loaded" onRetry={() => void profile.reload()} />;
  return <StudentContext value={{ student, refresh: profile.reload }}>{children}</StudentContext>;
}
