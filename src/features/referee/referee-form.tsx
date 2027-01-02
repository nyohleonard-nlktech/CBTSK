"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { AccountFrame } from "@/features/session/account-frame";
import { Loading } from "@/features/session/session";
import { formatDate } from "@/lib/format";
import { callApi } from "@/lib/data/client";
import type { RefereeInvitation } from "./invitation";

type View =
  | { name: "loading" }
  | { name: "unavailable" | "unreachable"; message: string }
  | { name: "form"; token: string; invitation: RefereeInvitation }
  | { name: "done"; applicantName: string };

const maximumLength = 5000;

/** The page behind the link in a referee's email. No account is needed; the link is the key. */
export function RefereeForm() {
  const [view, setView] = useState<View>({ name: "loading" });

  const open = useCallback(async () => {
    const token = window.location.hash.slice(1);
    const answer = await callApi<RefereeInvitation>("/api/referee", { body: { token } });
    if (answer.error === null) setView({ name: "form", token, invitation: answer.data });
    // Only these two answers mean that the link itself is no good.
    else setView({ name: [404, 410].includes(answer.status) ? "unavailable" : "unreachable", message: answer.error });
  }, []);

  useEffect(() => {
    const start = window.setTimeout(() => void open());
    return () => window.clearTimeout(start);
  }, [open]);

  return (
    <AccountFrame title="Your recommendation" text="Only the admissions staff can read what you write. The applicant cannot.">
      {view.name === "loading" && <Loading label="Opening your link…" />}
      {view.name === "unavailable" && (
        <Notice tone="error" title="This link cannot be used"><p>{view.message} Ask the applicant to send the request again.</p></Notice>
      )}
      {view.name === "unreachable" && (
        <div className="space-y-4">
          <Notice tone="error" title="We could not open your link"><p>{view.message}</p></Notice>
          <Button onClick={() => { setView({ name: "loading" }); void open(); }}>Try again</Button>
        </div>
      )}
      {view.name === "form" && (
        <RecommendationForm
          invitation={view.invitation}
          onSubmit={(recommendation) => callApi("/api/referee", { body: { token: view.token, recommendation } })}
          onDone={() => setView({ name: "done", applicantName: view.invitation.applicantName })}
        />
      )}
      {view.name === "done" && (
        <Notice tone="success" title="Thank you"><p>Your recommendation for {view.applicantName} has been received. You can close this page.</p></Notice>
      )}
    </AccountFrame>
  );
}

type RecommendationFormProps = {
  invitation: RefereeInvitation;
  onSubmit: (recommendation: string) => Promise<{ error: string | null }>;
  onDone: () => void;
};

function RecommendationForm({ invitation, onSubmit, onDone }: RecommendationFormProps) {
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return setFieldError("Write your recommendation before you send it.");
    setFieldError("");
    setBusy(true);
    const { error } = await onSubmit(text);
    if (error === null) return onDone();
    setProblem(error);
    setBusy(false);
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <div>
        <h2 className="text-3xl">For {invitation.applicantName}</h2>
        <p className="mt-2 text-lg text-muted">Dear {invitation.refereeName}, {invitation.applicantName} named you as a referee ({invitation.relationship}). Please reply by {formatDate(invitation.expiresAt)}.</p>
      </div>
      {problem && <Notice tone="error"><p>{problem}</p></Notice>}
      <TextAreaField
        label="Your recommendation"
        hint="How long have you known this person? What do you see of their character, faith and readiness for study?"
        rows={12}
        maxLength={maximumLength}
        value={text}
        error={fieldError}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="text-muted">{(maximumLength - text.length).toLocaleString("en-GB")} characters left</p>
      <Button type="submit" busyLabel={busy && "Sending…"}>Send recommendation</Button>
    </form>
  );
}
