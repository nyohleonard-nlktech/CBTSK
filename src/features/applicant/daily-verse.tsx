"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/session/session";
import type { QuoteRow } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";

const millisecondsPerDay = 86_400_000;

/** "Paul, 2 Timothy 2:15 (KJV)" */
export function quoteSource({ author, source, translation }: Pick<QuoteRow, "author" | "source" | "translation">): string {
  return `${author ? `${author}, ` : ""}${source}${translation ? ` (${translation})` : ""}`;
}

/** One approved verse for today, the same for everyone. "Show another" moves on to the next one. */
export function DailyVerse() {
  const { db, user } = useSession();
  const quotes = useQuery(useCallback(() => db.from("quotes").select("id,text,author,source,translation").eq("status", "approved").order("id"), [db]));
  const [today] = useState(() => Math.floor(Date.now() / millisecondsPerDay));
  const [skipped, setSkipped] = useState(0);
  const [message, setMessage] = useState("");
  const quote = quotes.data?.length ? quotes.data[(today + skipped) % quotes.data.length] : null;
  if (!quote) return null;

  async function save(quoteId: string) {
    const { error } = await db.from("quote_favorites")
      .upsert({ user_id: user.id, quote_id: quoteId }, { onConflict: "user_id,quote_id", ignoreDuplicates: true });
    setMessage(error ? "The verse could not be saved." : "Saved.");
  }

  return (
    <section aria-label="Verse for today" className="card border-l-4 border-l-gold p-6">
      <blockquote>
        <p className="font-display text-2xl leading-snug">{quote.text}</p>
        <footer className="mt-3 text-muted">{quoteSource(quote)}</footer>
      </blockquote>
      <div className="no-print mt-4 flex flex-wrap items-center gap-3">
        <Button tone="secondary" onClick={() => void save(quote.id)}>Save verse</Button>
        <Button tone="secondary" onClick={() => { setSkipped(skipped + 1); setMessage(""); }}>Show another</Button>
        <p role="status">{message}</p>
      </div>
    </section>
  );
}
