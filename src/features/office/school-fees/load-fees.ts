import type { DataClient } from "@/lib/data/client";
import type { SchoolFeeRow } from "@/lib/data/types";

export type FeeSummary = SchoolFeeRow & {
  /** Students who have this charge now. Cancelled charges are left out. */
  charged: number;
  /** Money received, in francs. */
  received: number;
  /** True once anybody was ever charged, also when that charge was cancelled later. */
  everCharged: boolean;
};

/** The database answers with at most 500 rows, so longer lists are read in parts. */
const batchSize = 500;

const chargesOf = (db: DataClient, feeIds: string[], from: number) => db.from("invoices")
  .select("id,school_fee_id,status,payments(amount_minor,status)", { count: "exact" })
  .in("school_fee_id", feeIds).order("id").range(from, from + batchSize - 1);
type Charge = NonNullable<Awaited<ReturnType<typeof chargesOf>>["data"]>[number];

/** The fees of one academic year, with how many students were charged and how much came in. */
export async function loadFees(db: DataClient, yearId: string) {
  const fees = await db.from("school_fees").select("*").eq("academic_year_id", yearId).order("programme_id").order("study_year").order("label");
  if (fees.error) return { data: null, error: fees.error };

  const charges: Charge[] = [];
  let total = 0;
  if (fees.data.length > 0) {
    do {
      const { data, count, error } = await chargesOf(db, fees.data.map(({ id }) => id), charges.length);
      if (error) return { data: null, error };
      if (data.length === 0) break;
      charges.push(...data);
      total = count ?? 0;
    } while (charges.length < total);
  }
  return { data: fees.data.map((fee) => summarize(fee, charges.filter((charge) => charge.school_fee_id === fee.id))), error: null };
}

function summarize(fee: SchoolFeeRow, charges: Charge[]): FeeSummary {
  const payments = charges.flatMap((charge) => charge.payments).filter((payment) => payment.status === "succeeded");
  return {
    ...fee,
    charged: charges.filter((charge) => charge.status !== "void").length,
    received: payments.reduce((sum, payment) => sum + Number(payment.amount_minor), 0),
    everCharged: charges.length > 0,
  };
}
