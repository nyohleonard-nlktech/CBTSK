"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Notice, type NoticeTone } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { Notices } from "@/features/shared/notices";
import { formatDateTime, formatTime } from "@/lib/format";
import type { StudentStatus } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { addDays } from "@/lib/week";
import { describeBalance } from "./balance";
import { roomAndLecturer } from "./lesson-detail";
import { useStudent } from "./student-shell";

const statusLabels: Record<StudentStatus, string> = {
  active: "Active", deferred: "Deferred", withdrawn: "Withdrawn", completed: "Completed", graduated: "Graduated",
};
const statusNotices: Record<Exclude<StudentStatus, "active">, { tone: NoticeTone; title: string; text: string }> = {
  deferred: { tone: "warning", title: "Your studies are deferred", text: "Contact the Registrar when you want to continue, or if this is not right." },
  withdrawn: { tone: "warning", title: "You are withdrawn from the seminary", text: "Contact the Registrar if this is not right." },
  completed: { tone: "info", title: "You have completed your studies", text: "You can still see your results and school fees here." },
  graduated: { tone: "success", title: "You have graduated", text: "Congratulations. You can still see your results and school fees here." },
};

export function OverviewPage() {
  const { db } = useSession();
  const { student } = useStudent();
  const person = useQuery(useCallback(() => db.from("user_profiles").select("first_name").eq("user_id", student.user_id).maybeSingle(), [db, student.user_id]));
  if (person.loading) return <Loading />;

  return (
    <div className="space-y-8">
      <h1 className="text-4xl">Welcome, {person.data?.first_name || student.display_name}</h1>
      {student.status !== "active" && (
        <Notice tone={statusNotices[student.status].tone} title={statusNotices[student.status].title}><p>{statusNotices[student.status].text}</p></Notice>
      )}
      <StudentFacts />
      <FeesSummary />
      <NextLessons />
      <section aria-labelledby="notices-title" className="space-y-4">
        <SectionHeading id="notices-title" title="Latest notices" href="/student/notices" link="All notices" />
        <Notices limit={2} />
      </section>
    </div>
  );
}

function SectionHeading({ id, title, href, link }: { id: string; title: string; href: string; link: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4">
      <h2 id={id} className="text-2xl">{title}</h2>
      <Link href={href} className="text-link inline-flex min-h-11 items-center">{link}</Link>
    </div>
  );
}

function StudentFacts() {
  const { student } = useStudent();
  const facts = [
    ["Programme", student.programme], ["Campus", student.campus], ["Year of study", `Year ${student.study_year}`], ["Status", statusLabels[student.status]],
  ];
  return (
    <dl className="card grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <dt className="text-muted">Matricule</dt>
        <dd className="text-lg font-semibold"><span className="break-all">{student.matricule}</span><CopyMatricule value={student.matricule} /></dd>
      </div>
      {facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-semibold">{value}</dd></div>)}
    </dl>
  );
}

function CopyMatricule({ value }: { value: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }
  return (
    <button type="button" onClick={copy} className="no-print ml-1 inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-base text-crest hover:bg-crest-tint">
      {result === "copied" ? <Check aria-hidden="true" className="size-5" /> : <Copy aria-hidden="true" className="size-5" />}
      <span aria-live="polite">{{ idle: "Copy", copied: "Copied", failed: "Could not copy" }[result]}</span>
    </button>
  );
}

function FeesSummary() {
  const { student } = useStudent();
  const { label, value } = describeBalance(Number(student.balance));
  return (
    <section aria-labelledby="fees-title" className="card p-6">
      <SectionHeading id="fees-title" title="School fees" href="/student/fees" link="See your fees" />
      <p className="mt-2 text-muted">{label}</p>
      <p className="font-display text-3xl text-crest">{value}</p>
    </section>
  );
}

const lessonsShown = 4;

function NextLessons() {
  const { db } = useSession();
  const [now] = useState(() => new Date());
  const lessons = useQuery(useCallback(
    () => db.rpc("list_timetable", { p_from: now.toISOString(), p_to: addDays(now, 7).toISOString(), p_view: "attending" }, { get: true }), [db, now]));

  return (
    <section aria-labelledby="lessons-title" className="space-y-4">
      <SectionHeading id="lessons-title" title="Next lessons" href="/student/timetable" link="Full timetable" />
      {lessons.loading ? <Loading /> : !lessons.data ? <Notice tone="error"><p>Your lessons could not be loaded. Reload the page to try again.</p></Notice>
        : lessons.data.length === 0 ? <p className="card p-8 text-center text-muted">No lessons in the next 7 days.</p> : (
          <ul className="card divide-y divide-line">
            {lessons.data.slice(0, lessonsShown).map((lesson) => (
              <li key={lesson.id} className="px-5 py-4">
                <p className="font-semibold">{lesson.course_code} {lesson.course_title}</p>
                <p>{formatDateTime(lesson.starts_at)} to {formatTime(lesson.ends_at)}</p>
                <p className="text-muted">{roomAndLecturer(lesson)}</p>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
