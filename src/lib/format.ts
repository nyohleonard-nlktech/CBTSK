/** Amounts are whole francs; the CFA franc has no cents. */
export function formatMoney(amount: number): string {
  return `${amount.toLocaleString("en-GB")} CFA`;
}

/** "30 December 2026". Dates without a time are read as written, not shifted by time zone. */
export function formatDate(value: string | null | undefined, fallback = "Not set"): string {
  if (!value) return fallback;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Date(value).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: dateOnly ? "UTC" : undefined });
}

/** "Tuesday 1 June 2027 at 09:00", always in Cameroon time. */
export function formatDateTime(value: string | null | undefined, fallback = "Not set"): string {
  if (!value) return fallback;
  return new Date(value).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Douala" });
}

/** Cameroon is one hour ahead of UTC all year. */
const cameroonOffset = 3_600_000;

/** Turns a stored time into the value of a datetime-local box, in Cameroon time. */
export function toCameroonInput(value: string): string {
  return new Date(Date.parse(value) + cameroonOffset).toISOString().slice(0, 16);
}

/** Turns "2027-06-01T09:00" from a datetime-local box, meant as Cameroon time, into a full time. */
export function fromCameroonInput(value: string): string {
  return `${value}:00+01:00`;
}

/** "09:00", in Cameroon time. */
export function formatTime(value: string): string {
  return toCameroonInput(value).slice(11);
}

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthOptions = monthNames.map((label, index) => ({ value: String(index + 1), label }));

/** "Regular (August to May)" */
export function formatCalendar({ name, start_month, end_month }: { name: string; start_month: number; end_month: number }): string {
  return `${name} (${monthNames[start_month - 1]} to ${monthNames[end_month - 1]})`;
}

/** An academic year has up to three semesters. The database has the same limit. */
export const termNumbers = ["1", "2", "3"];

/** "Semester 1" */
export function formatTerm(term: string): string {
  return `Semester ${term}`;
}

/** "marriage_certificate" becomes "Marriage certificate". */
export function humanize(value: string): string {
  const words = value.replaceAll("_", " ").toLowerCase().replace(/\bid\b/, "ID");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
