"use client";

import { useState } from "react";
import { SelectField, TextField } from "@/components/ui/field";
import { libraryKinds } from "@/content/library";
import type { PublicLibraryItem } from "@/lib/server/website";

const shownAtOnce = 100;
/** "Théologie" and "theologie" find each other. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Finds books by title, author or shelf, without leaving the page. */
export function LibrarySearch({ items }: { items: PublicLibraryItem[] }) {
  const [words, setWords] = useState("");
  const [kind, setKind] = useState("");
  const wanted = plain(words).split(/\s+/).filter(Boolean);
  const found = items.filter((item) => {
    const text = plain([item.title, item.author, item.location].join(" "));
    return (!kind || item.kind === kind) && wanted.every((word) => text.includes(word));
  });
  return (
    <div className="space-y-6">
      <div className="grid max-w-3xl gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="Search by title or author" type="search" value={words} onChange={(event) => setWords(event.target.value)} />
        <SelectField label="Type" placeholder="All types" options={Object.entries(libraryKinds).map(([value, label]) => ({ value, label }))} value={kind} onChange={(event) => setKind(event.target.value)} />
      </div>
      <p role="status" className="text-muted">{found.length} of {items.length} {items.length === 1 ? "item" : "items"}{found.length > shownAtOnce && `. The first ${shownAtOnce} are shown; search to narrow the list.`}</p>
      <ul className="max-w-4xl divide-y divide-line border-y border-line">
        {found.slice(0, shownAtOnce).map((item) => (
          <li key={item.id} className="py-4">
            <h3 className="font-sans text-lg font-bold">{item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-link">{item.title}</a> : item.title}</h3>
            <p className="text-muted">{[item.author, libraryKinds[item.kind], item.location && `Shelf: ${item.location}`].filter(Boolean).join(". ")}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
