import { Badge, type BadgeTone } from "@/components/ui/status-badge";
import type { ClassSummary } from "@/lib/data/types";

/** Where the results of a class are: with the lecturer, with the registrar, or published. */
export function ResultsBadge({ summary }: { summary: Pick<ClassSummary, "results_status" | "results_note"> }) {
  const { label, tone } = describeResults(summary);
  return <Badge tone={tone}>{label}</Badge>;
}

function describeResults({ results_status, results_note }: Pick<ClassSummary, "results_status" | "results_note">): { label: string; tone: BadgeTone } {
  if (results_status === "published") return { label: "Results published", tone: "good" };
  if (results_status === "submitted") return { label: "Results with registrar", tone: "active" };
  // Open results carry a note only after the registrar sent them back.
  return results_note ? { label: "Results returned", tone: "attention" } : { label: "Marks open", tone: "neutral" };
}
