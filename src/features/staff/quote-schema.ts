import { z } from "zod";
import { parseCsv } from "@/lib/csv";

export const quoteCategories = ["biblical", "theological", "educational", "moral", "ministry"] as const;

const optionalText = (limit: number) => z.string().trim().max(limit).optional().default("");

export const quoteSchema = z.object({
  text: z.string().trim().min(1, "Enter the text.").max(1000, "Use up to 1,000 characters."),
  author: optionalText(200),
  source: z.string().trim().min(1, "Enter the source.").max(250),
  translation: optionalText(40),
  category: z.enum(quoteCategories),
  rights_note: optionalText(500),
  status: z.enum(["draft", "approved", "archived"]),
}).superRefine((quote, context) => {
  // The database has the same rules; here they are shown next to the field.
  if (quote.category === "biblical" && !["KJV", "WEB"].includes(quote.translation)) {
    context.addIssue({ code: "custom", path: ["translation"], message: "Use KJV or WEB, which are free to publish." });
  }
  if (quote.category !== "biblical" && quote.status === "approved") {
    if (!quote.author) context.addIssue({ code: "custom", path: ["author"], message: "Name the author before approving." });
    if (!quote.rights_note) context.addIssue({ code: "custom", path: ["rights_note"], message: "Say why we may publish it." });
  }
});

export type QuoteValues = z.infer<typeof quoteSchema>;
export const csvColumns = Object.keys(quoteSchema.shape);

/** Checks every row, so staff see all problems at once and nothing is half imported. */
export function readQuoteCsv(text: string): { quotes: QuoteValues[]; problems: string[] } {
  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch (error) {
    return { quotes: [], problems: [error instanceof Error ? error.message : "The file could not be read."] };
  }
  const headers = (rows.shift() ?? []).map((header) => header.trim().toLowerCase());
  const missing = csvColumns.filter((column) => !headers.includes(column));
  if (missing.length) return { quotes: [], problems: [`Missing columns: ${missing.join(", ")}.`] };

  const quotes: QuoteValues[] = [];
  const problems: string[] = [];
  rows.forEach((cells, index) => {
    const result = quoteSchema.safeParse(Object.fromEntries(headers.map((header, column) => [header, (cells[column] ?? "").trim()])));
    if (result.success) quotes.push(result.data);
    else problems.push(`Row ${index + 2}, ${result.error.issues[0].path.join(".")}: ${result.error.issues[0].message}`);
  });
  return { quotes, problems };
}
