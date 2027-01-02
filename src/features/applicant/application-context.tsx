"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { seminary } from "@/content/site";
import { Loading, LoadProblem, signOut, useSession } from "@/features/session/session";
import type { DataClient } from "@/lib/data/client";
import type { Json } from "@/lib/data/types";
import type { StepKey } from "./steps";

/** Everything the portal shows about one application, loaded together. */
async function loadApplication(db: DataClient, applicationId: string, userId: string) {
  const [application, profile, steps, blockers, student, openIntake] = await Promise.all([
    db.from("applications").select("*,campuses(name),programmes(name),admission_cycles(label,application_deadline)").eq("id", applicationId).single(),
    db.from("user_profiles").select("first_name,last_name,phone").eq("user_id", userId).single(),
    db.from("application_step_progress").select("step_key,status,data").eq("application_id", applicationId),
    // What still stops this application from being submitted, decided by the database.
    db.rpc("application_blockers", { p_application_id: applicationId }, { get: true }),
    db.from("students").select("matricule").eq("source_application_id", applicationId).maybeSingle(),
    db.from("admission_cycles").select("id,label").eq("status", "open").order("code", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!application.data || !profile.data || !steps.data || !blockers.data) return null;
  return {
    application: application.data, profile: profile.data, steps: steps.data, blockers: blockers.data,
    matricule: student.data?.matricule ?? null, openIntake: openIntake.data ?? null,
  };
}

type LoadedApplication = NonNullable<Awaited<ReturnType<typeof loadApplication>>>;
type ApplicationContextValue = LoadedApplication & {
  /** Answers can change only before submission, or after staff ask for more information. */
  editable: boolean;
  isComplete: (key: StepKey) => boolean;
  /** What the database still finds missing in one section. */
  problemsIn: (key: StepKey) => string[];
  /** Keeps a draft in memory, so the section shows it again when the applicant comes back. */
  rememberDraft: (key: StepKey, data: Json) => void;
  refresh: () => Promise<void>;
  /** Opens a second application when a newer intake is open. */
  startNew: () => Promise<void>;
};

const ApplicationContext = createContext<ApplicationContextValue | null>(null);

export function useApplication(): ApplicationContextValue {
  const value = useContext(ApplicationContext);
  if (!value) throw new Error("useApplication needs <ApplicationProvider> above it.");
  return value;
}

type View = { name: "loading" } | { name: "failed" } | { name: "nothing-open" } | { name: "ready"; loaded: LoadedApplication };

/** Loads the signed-in person's application once and shares it with every portal page. */
export function ApplicationProvider({ children }: { children: ReactNode }) {
  const { db, user } = useSession();
  const [view, setView] = useState<View>({ name: "loading" });

  const load = useCallback(async (startNew: boolean) => {
    // Creates the application on the first visit and returns the same one afterwards.
    const { data: id, error } = await db.rpc("start_application", { p_new: startNew });
    if (!error && !id) return setView({ name: "nothing-open" });
    const loaded = id ? await loadApplication(db, id, user.id) : null;
    // A failed refresh keeps the page that is already open.
    setView((current) => (loaded ? { name: "ready", loaded } : current.name === "ready" ? current : { name: "failed" }));
  }, [db, user.id]);

  const rememberDraft = useCallback((key: StepKey, data: Json) => {
    setView((current) => {
      if (current.name !== "ready") return current;
      const others = current.loaded.steps.filter((step) => step.step_key !== key);
      return { name: "ready", loaded: { ...current.loaded, steps: [...others, { step_key: key, status: "in_progress", data }] } };
    });
  }, []);

  useEffect(() => {
    const start = window.setTimeout(() => void load(false));
    return () => window.clearTimeout(start);
  }, [load]);

  if (view.name === "loading") return <Loading label="Opening your application…" />;
  if (view.name === "failed") return <LoadProblem title="Your application could not be loaded" onRetry={() => void load(false)} />;
  if (view.name === "nothing-open") return <NothingOpen />;

  const { loaded } = view;
  const value: ApplicationContextValue = {
    ...loaded,
    editable: ["draft", "awaiting_information"].includes(loaded.application.status),
    isComplete: (key) => loaded.steps.some((step) => step.step_key === key && step.status === "complete"),
    problemsIn: (key) => loaded.blockers.filter((blocker) => blocker.step_key === key).map((blocker) => blocker.message),
    rememberDraft,
    refresh: () => load(false),
    startNew: () => load(true),
  };
  return <ApplicationContext value={value}>{children}</ApplicationContext>;
}

/** Between intakes there is nothing to fill in. Staff accounts also arrive here, because they do not apply. */
function NothingOpen() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl space-y-5 p-5 py-16">
      <h1 className="text-4xl">Applications are closed</h1>
      <Notice><p>Your account is ready. Come back when the next intake opens, or write to <a className="text-link" href={`mailto:${seminary.admissionsEmail}`}>{seminary.admissionsEmail}</a>.</p></Notice>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/admissions">See entry requirements</ButtonLink>
        <ButtonLink tone="secondary" href="/admin/applications">Staff area</ButtonLink>
        <Button tone="secondary" onClick={() => void signOut()}>Sign out</Button>
      </div>
    </main>
  );
}
