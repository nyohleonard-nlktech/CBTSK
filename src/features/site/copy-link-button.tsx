"use client";

import { Check, Link2 } from "lucide-react";
import { useState } from "react";

/** Copies the address of one section, so it can be shared. */
export function CopyLinkButton({ path, label }: { path: `/${string}`; label: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <button type="button" onClick={copy} aria-label={`Copy link to ${label}`} className="no-print inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control px-2 text-base font-semibold text-crest hover:bg-crest-tint">
      {result === "copied" ? <Check aria-hidden="true" className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
      <span aria-live="polite">{{ idle: "Copy link", copied: "Copied", failed: "Could not copy" }[result]}</span>
    </button>
  );
}
