import { formatMoney } from "@/lib/format";

/** Says what a balance means. Below zero, the student has paid more than was asked. */
export function describeBalance(balance: number): { label: string; value: string } {
  if (balance > 0) return { label: "Still to pay", value: formatMoney(balance) };
  if (balance < 0) return { label: "Your credit", value: formatMoney(-balance) };
  return { label: "Still to pay", value: "Nothing" };
}
