import { Badge, type BadgeTone } from "@/components/ui/status-badge";
import type { StudentStatus } from "@/lib/data/types";
import { formatMoney } from "@/lib/format";

/** The one place where the office names each student status. */
export const studentStatuses: Record<StudentStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "good" },
  deferred: { label: "Deferred", tone: "attention" },
  withdrawn: { label: "Withdrawn", tone: "bad" },
  completed: { label: "Completed", tone: "neutral" },
  graduated: { label: "Graduated", tone: "active" },
};

export const statusOptions = Object.entries(studentStatuses).map(([value, { label }]) => ({ value, label }));

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  const { label, tone } = studentStatuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** A programme has at most 8 years of study. The database has the same limit. */
export const studyYearOptions = [1, 2, 3, 4, 5, 6, 7, 8].map((year) => ({ value: String(year), label: `Year ${year}` }));

/** "12,000 CFA to pay". A negative balance is money the student has too much. */
export function describeBalance(balance: number): string {
  if (balance === 0) return "Nothing to pay";
  return balance > 0 ? `${formatMoney(balance)} to pay` : `${formatMoney(-balance)} credit`;
}
