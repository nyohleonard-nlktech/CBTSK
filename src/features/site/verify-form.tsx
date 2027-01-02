"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { callApi } from "@/lib/data/client";
import { formatDate } from "@/lib/format";

type Found = { kind: "admission_letter" | "transcript"; number: string; name: string; programme: string; issued_at: string; revoked: boolean };
type Answer = { problem: string } | { found: Found } | null;

export function VerifyForm() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>(null);

  async function check(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { data, error } = await callApi<Found>("/api/verify", { body: { code } });
    setAnswer(error !== null ? { problem: error } : { found: data });
    setBusy(false);
  }

  return (
    <div className="max-w-xl space-y-6">
      <form onSubmit={check} className="space-y-4">
        <TextField label="Code on the document" hint="12 letters and numbers, for example 1A2B 3C4D 5E6F" autoComplete="off" autoCapitalize="characters" required value={code} onChange={(event) => setCode(event.target.value)} />
        <Button type="submit" busyLabel={busy && "Checking…"}>Check</Button>
      </form>
      <div aria-live="polite">
        {answer && "problem" in answer && <Notice tone="error"><p>{answer.problem}</p></Notice>}
        {answer && "found" in answer && <Result found={answer.found} />}
      </div>
    </div>
  );
}

function Result({ found }: { found: Found }) {
  const facts = [["Document", found.kind === "transcript" ? "Transcript" : "Admission letter"], ["Number", found.number], ["Name", found.name], ["Programme", found.programme], ["Issued on", formatDate(found.issued_at)]];
  return (
    <div className="space-y-4">
      {found.revoked
        ? <Notice tone="error" title="This document was cancelled"><p>The seminary issued it, but it is no longer valid.</p></Notice>
        : <Notice tone="success" title="This document is real"><p>Compare these details with the paper. They must be the same.</p></Notice>}
      <dl className="card grid gap-4 p-5 sm:grid-cols-2">{facts.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
    </div>
  );
}
