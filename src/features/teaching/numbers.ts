/**
 * Reads a number the way people type it: "14.5" and "14,5" are the same.
 * Gives null for an empty box and NaN for anything that is not a number with up to two decimals.
 */
export function readNumber(text: string): number | null {
  const typed = text.trim();
  if (typed === "") return null;
  return /^\d+([.,]\d{0,2})?$/.test(typed) ? Number(typed.replace(",", ".")) : NaN;
}

/** Adds weights such as 33.33 without the tiny errors of computer decimals. */
export function addUp(numbers: number[]): number {
  return Math.round(numbers.reduce((sum, number) => sum + number, 0) * 100) / 100;
}
