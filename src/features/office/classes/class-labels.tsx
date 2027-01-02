import { Badge, type BadgeTone } from "@/components/ui/status-badge";
import type { ClassSummary, ResultsStatus } from "@/lib/data/types";

/** Results as the office sees them: submitted means that the registrar has to act. */
export const resultsStates: Record<ResultsStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "Waiting for you", tone: "attention" },
  open: { label: "With the lecturer", tone: "neutral" },
  published: { label: "Published", tone: "good" },
};

export function ResultsBadge({ status }: { status: ResultsStatus }) {
  const { label, tone } = resultsStates[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function Lecturers({ names }: { names: ClassSummary["lecturers"] }) {
  return names ? <span>{names}</span> : <Badge tone="attention">No lecturer yet</Badge>;
}

export const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
