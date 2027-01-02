"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormProvider, get, useForm, type FieldErrors, type FieldValues } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useSession } from "@/features/session/session";
import type { Json } from "@/lib/data/types";
import { databaseMessage } from "@/lib/data/client";
import { useApplication } from "./application-context";
import { useDraft, type DraftState } from "./draft";
import { nextIncompleteStep, stepPath, type StepKey } from "./steps";

const draftMessages: Record<DraftState, string> = {
  idle: "Your answers save as you type.",
  saving: "Saving…",
  saved: "Draft saved.",
  failed: "Draft not saved yet. We keep trying while this page is open.",
  "signed-out": "Draft not saved: your sign-in has ended. Sign in again in a new tab, then save here.",
};

type StepFormProps = {
  stepKey: StepKey;
  schema: z.ZodType<FieldValues, FieldValues>;
  defaults: FieldValues;
  children: ReactNode;
};

/**
 * The form around every section the applicant fills in. It restores saved answers, saves drafts,
 * checks the answers, marks the section complete and moves on to the next one.
 */
export function StepForm({ stepKey, schema, defaults, children }: StepFormProps) {
  const router = useRouter();
  const { db } = useSession();
  const { application, steps, editable, isComplete, refresh } = useApplication();
  const complete = isComplete(stepKey);
  const [problem, setProblem] = useState("");

  // Saved answers are read once, when the page opens; after that the form itself is the truth.
  const [initialValues] = useState(() => {
    const saved = steps.find((step) => step.step_key === stepKey)?.data;
    return { ...defaults, ...(saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {}) };
  });
  const form = useForm<FieldValues>({ resolver: zodResolver(schema), defaultValues: initialValues, shouldFocusError: false });
  const { errors, isSubmitting, submitCount } = form.formState;
  const draft = useDraft(application.id, stepKey);

  // A finished section stays as it is until the applicant saves again, so drafts stop there.
  const savesDrafts = editable && !complete;
  const { schedule } = draft;
  useEffect(() => {
    if (!savesDrafts) return;
    return form.subscribe({ formState: { values: true }, callback: ({ values }) => schedule(values) });
  }, [form, savesDrafts, schedule]);

  async function save(values: FieldValues) {
    setProblem("");
    await draft.cancel();
    const { error } = await db.rpc("complete_application_step", {
      p_application_id: application.id, p_step_key: stepKey, p_data: values as Json,
    });
    if (error) {
      setProblem(databaseMessage(error, "This section could not be saved. Check your connection and try again."));
      return;
    }
    await refresh();
    const next = nextIncompleteStep(stepKey, isComplete);
    router.push(next ? stepPath(next) : "/apply/dashboard");
  }

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={form.handleSubmit(save)} className="space-y-6">
        {submitCount > 0 && <ErrorSummary errors={errors} attempt={submitCount} />}
        {problem && <Notice tone="error"><p>{problem}</p></Notice>}
        <fieldset disabled={!editable || isSubmitting} className="min-w-0 space-y-6">{children}</fieldset>
        {editable && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-6">
            <Button type="submit" busyLabel={isSubmitting && "Saving…"}>{complete ? "Save changes" : "Save and continue"}</Button>
            <p role="status" className={["failed", "signed-out"].includes(draft.state) ? "font-semibold text-danger" : "text-muted"}>
              {savesDrafts ? draftMessages[draft.state] : "This section is complete. Changes are kept when you save."}
            </p>
          </div>
        )}
      </form>
    </FormProvider>
  );
}

/** Turns nested form errors into a flat list of field paths and messages. */
function listErrors(errors: FieldErrors, path = ""): { name: string; message: string }[] {
  return Object.entries(errors).flatMap(([key, error]) => {
    if (!error || key === "ref") return [];
    const name = path ? `${path}.${key}` : key;
    if (typeof error.message === "string" && error.message) return [{ name, message: error.message }];
    return typeof error === "object" ? listErrors(error as FieldErrors, name) : [];
  });
}

/** Appears after a failed save, takes the focus, and links to each field that needs attention. */
function ErrorSummary({ errors, attempt }: { errors: FieldErrors; attempt: number }) {
  const summary = useRef<HTMLDivElement>(null);
  const problems = listErrors(errors);
  const hasProblems = problems.length > 0;
  useEffect(() => {
    if (hasProblems) summary.current?.focus();
    // Focus once per attempt, not each time a field is corrected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (!hasProblems) return null;
  return (
    <div ref={summary} tabIndex={-1} role="alert" className="rounded-control border border-danger bg-danger-tint p-4">
      <p className="font-bold">Check these answers</p>
      <ul className="mt-1 list-disc pl-5">
        {problems.map(({ name, message }) => (
          <li key={name}>
            <button type="button" className="py-1 text-left text-danger underline underline-offset-4" onClick={() => document.getElementsByName(name)[0]?.focus()}>{message}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The message for one field, including fields inside lists such as "referees.0.email". */
export function errorFor(errors: FieldErrors, name: string): string | undefined {
  const error = get(errors, name) as { message?: string; root?: { message?: string } } | undefined;
  return error?.message ?? error?.root?.message;
}
