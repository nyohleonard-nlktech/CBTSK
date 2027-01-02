"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/features/session/session";
import type { Json } from "@/lib/data/types";
import { isSignedOut } from "@/lib/data/client";
import { useApplication } from "./application-context";
import type { StepKey } from "./steps";

export type DraftState = "idle" | "saving" | "saved" | "failed" | "signed-out";

const pauseBeforeSaving = 1000;
const pauseBeforeRetrying = 10_000;

/**
 * Saves a section shortly after the applicant stops typing.
 * Saves run one after another, so an older answer can never overwrite a newer one.
 */
export function useDraft(applicationId: string, stepKey: StepKey) {
  const { db } = useSession();
  const { rememberDraft } = useApplication();
  const [state, setState] = useState<DraftState>("idle");
  const timer = useRef<number | undefined>(undefined);
  const waiting = useRef<Json | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  /** Saves whatever is waiting now, and finishes when every earlier save has finished. */
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const data = waiting.current;
    waiting.current = null;
    if (data !== null) {
      rememberDraft(stepKey, data);
      queue.current = queue.current.then(async () => {
        setState("saving");
        const { error } = await db.from("application_step_progress").upsert(
          { application_id: applicationId, step_key: stepKey, status: "in_progress", data },
          { onConflict: "application_id,step_key" },
        );
        if (error) waiting.current ??= data; // Keep it for the next try, unless something newer was typed.
        setState(!error ? "saved" : isSignedOut(error) ? "signed-out" : "failed");
      });
    }
    return queue.current;
  }, [applicationId, stepKey, db, rememberDraft]);

  const schedule = useCallback((values: unknown) => {
    // Form values are plain data; this copy drops anything that cannot be stored.
    waiting.current = JSON.parse(JSON.stringify(values)) as Json;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), pauseBeforeSaving);
  }, [flush]);

  /** Forgets an unsaved draft, because the finished section is about to be saved instead. */
  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    waiting.current = null;
    return queue.current;
  }, []);

  // A draft that could not be saved is tried again, and at once when the connection returns.
  useEffect(() => {
    if (state !== "failed") return;
    const retry = window.setInterval(() => void flush(), pauseBeforeRetrying);
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(retry);
      window.removeEventListener("online", onOnline);
    };
  }, [state, flush]);

  // Leaving the page, or switching apps on a phone, saves at once.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  return { state, schedule, flush, cancel };
}
