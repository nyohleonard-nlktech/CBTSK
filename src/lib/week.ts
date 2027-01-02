const day = 86_400_000;
const cameroonOffset = 3_600_000;

/** Monday 00:00 in Cameroon of the week that contains this moment. */
export function startOfWeek(moment: Date): Date {
  const local = new Date(moment.getTime() + cameroonOffset);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const daysSinceMonday = (local.getUTCDay() + 6) % 7;
  return new Date(midnight - daysSinceMonday * day - cameroonOffset);
}

export function addDays(moment: Date, count: number): Date {
  return new Date(moment.getTime() + count * day);
}

/** "2027-03-01": the Cameroon date of a moment. Good for grouping lessons by day. */
export function cameroonDate(moment: Date | string): string {
  return new Date(new Date(moment).getTime() + cameroonOffset).toISOString().slice(0, 10);
}
