import type { ReactNode } from "react";
import type { ApplicationStatus } from "@/lib/data/types";

export type BadgeTone = "neutral" | "active" | "good" | "attention" | "bad";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong bg-white text-ink",
  active: "border-crest bg-crest-tint text-crest",
  good: "border-success bg-success-tint text-success",
  attention: "border-gold bg-gold-tint text-gold-ink",
  bad: "border-danger bg-danger-tint text-danger",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-control border px-2 py-0.5 text-base font-semibold ${tones[tone]}`}>{children}</span>;
}

/** The one place that names each application status, for applicants and staff alike. */
export const applicationStatuses: Record<ApplicationStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: "In progress", tone: "neutral" },
  submitted: { label: "Submitted", tone: "active" },
  awaiting_information: { label: "Needs changes", tone: "attention" },
  under_review: { label: "Under review", tone: "attention" },
  admitted: { label: "Admitted", tone: "good" },
  enrolled: { label: "Enrolled", tone: "good" },
  waitlisted: { label: "Waiting list", tone: "attention" },
  rejected: { label: "Not admitted", tone: "bad" },
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const { label, tone } = applicationStatuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}
