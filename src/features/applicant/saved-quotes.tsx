"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { useQuery } from "@/lib/data/use-query";
import { quoteSource } from "./daily-verse";

export function SavedQuotes() {
  const { db, user } = useSession();
  const saved = useQuery(useCallback(() => db.from("quote_favorites").select("quotes(id,text,author,source,translation)").eq("user_id", user.id), [db, user.id]));

  async function remove(quoteId: string) {
    await db.from("quote_favorites").delete().eq("user_id", user.id).eq("quote_id", quoteId);
    await saved.reload();
  }

  const quotes = saved.data?.flatMap(({ quotes: quote }) => quote ?? []) ?? [];
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-4xl">Saved verses</h1>
      {saved.loading ? <Loading /> : saved.failed ? <Notice tone="error"><p>Your saved verses could not be loaded.</p></Notice>
        : quotes.length === 0 ? <p className="text-lg text-muted">Press “Save verse” on the overview page to keep a verse here.</p> : (
          <ul className="space-y-4">
            {quotes.map((quote) => (
              <li key={quote.id} className="card border-l-4 border-l-gold p-6">
                <p className="font-display text-xl leading-snug">{quote.text}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-muted">{quoteSource(quote)}</p>
                  <Button tone="secondary" aria-label={`Remove ${quote.source}`} onClick={() => remove(quote.id)}>Remove</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
