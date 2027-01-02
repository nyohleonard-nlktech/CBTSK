"use client";

import Link from "next/link";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { startingPoints } from "@/content/programmes";
import { formatMoney } from "@/lib/format";

/** "What have you completed?" → the programme it opens, its fee and what to do next. */
export function ProgrammeFinder() {
  const [selectedId, setSelectedId] = useState(startingPoints[0].id);
  const match = startingPoints.find((point) => point.id === selectedId) ?? startingPoints[0];

  return (
    <div className="grid overflow-hidden rounded-card border border-line bg-white lg:grid-cols-2">
      <fieldset className="p-6 sm:p-8">
        <legend className="float-left mb-4 w-full font-display text-2xl leading-tight">What have you completed?</legend>
        <div className="clear-both grid gap-2">
          {startingPoints.map((point) => (
            <label key={point.id} className="flex min-h-14 items-center gap-3 rounded-control border border-line-strong px-4 py-3 leading-snug hover:border-crest has-checked:border-crest has-checked:bg-crest-tint has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-crest">
              <input
                type="radio"
                name="starting-point"
                value={point.id}
                checked={point.id === selectedId}
                onChange={() => setSelectedId(point.id)}
                className="size-5 shrink-0 accent-crest outline-none"
              />
              {point.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div aria-live="polite" className="on-crest flex flex-col justify-center bg-crest p-6 text-white sm:p-10">
        <p>You can apply for the</p>
        <p className="mt-1 font-display text-3xl leading-tight sm:text-4xl">{match.programmeName}</p>
        <p className="mt-4 max-w-prose text-white/90">{match.explanation}</p>
        <p className="mt-4">Application fee: <strong>{formatMoney(match.fee)}</strong></p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ButtonLink href="/apply" tone="gold">Start your application</ButtonLink>
          <Link href={`/admissions#${match.programme}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">See every requirement</Link>
        </div>
      </div>
    </div>
  );
}
