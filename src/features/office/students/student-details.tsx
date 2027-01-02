"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { useAccess } from "@/features/staff/staff-shell";
import type { StudentProfile } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { formatDate } from "@/lib/format";
import { TranscriptPanel } from "@/features/office/documents/document-panels";
import { AttendancePanel } from "./attendance-panel";
import { RecordPanel } from "./record-panel";
import { ResultsPanel } from "./results-panel";
import { StudentFeesPanel } from "./student-fees-panel";
import { describeBalance, StudentStatusBadge } from "./student-status";

/** Everything the office keeps about one student. Finance staff see only the fees. */
export function StudentDetails({ studentId }: { studentId: string }) {
  const { db } = useSession();
  const { admissions } = useAccess();
  const { data, loading, reload } = useQuery(useCallback(() => db.rpc("student_profile", { p_student_id: studentId }, { get: true }), [db, studentId]));
  if (loading) return <Loading label="Opening student…" />;
  const student = data?.[0];
  if (!student) {
    return (
      <div className="space-y-4">
        <Notice tone="error"><p>This student could not be opened. Check your connection and reload the page.</p></Notice>
        <BackLink />
      </div>
    );
  }

  // Only the results are printed. Everything else on this page is marked no-print.
  const fees = <Panel title="School fees" className="no-print"><StudentFeesPanel userId={student.user_id} onChange={reload} /></Panel>;
  return (
    <div className="space-y-6">
      <BackLink />
      <StudentHeader student={student} />
      {!admissions ? <div className="max-w-3xl">{fees}</div> : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] print:block">
          <aside className="no-print lg:order-2"><Panel title="Record"><RecordPanel student={student} onSaved={reload} /></Panel></aside>
          <div className="min-w-0 space-y-6 lg:order-1">
            {fees}
            <Panel title="Results" className="print:border-0 print:p-0"><ResultsPanel student={student} /></Panel>
            <Panel title="Official transcripts" className="no-print"><TranscriptPanel studentId={student.id} /></Panel>
            <Panel title="Attendance" className="no-print"><AttendancePanel studentId={student.id} /></Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function StudentHeader({ student }: { student: StudentProfile }) {
  return (
    <header className="no-print flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-4xl">{student.display_name}</h1>
        <p className="mt-1 text-lg text-muted">{student.programme}, year {student.study_year}, {student.campus}</p>
        <p className="mt-1 text-muted">Matricule {student.matricule}. Enrolled: {formatDate(student.enrolled_on, "date not recorded")}.</p>
        <p className="break-words text-muted">{[student.email, student.phone].filter(Boolean).join(", ")}</p>
        <p className="mt-2 font-semibold">{describeBalance(Number(student.balance))}</p>
      </div>
      <StudentStatusBadge status={student.status} />
    </header>
  );
}

function BackLink() {
  return <Link href="/admin/students" className="no-print text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft aria-hidden="true" className="size-5" />All students</Link>;
}

function Panel({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return <section aria-label={title} className={`card p-5 sm:p-6 ${className}`}><h2 className="mb-4 text-2xl">{title}</h2>{children}</section>;
}
