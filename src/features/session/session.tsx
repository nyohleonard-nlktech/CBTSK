"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { seminary } from "@/content/site";
import { auth, type User } from "@/lib/data/auth";
import { dataClient, type DataClient } from "@/lib/data/client";

type Session = { db: DataClient; user: User };
const SessionContext = createContext<Session | null>(null);

/** The database client and the signed-in person. Use it only inside <RequireSession>. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs <RequireSession> above it.");
  return session;
}

/** Signs out and loads a fresh page, so nothing about this person stays in memory. */
export async function signOut(): Promise<void> {
  const { error } = await auth.signOut();
  if (error) {
    // Say so plainly: on a shared phone, someone else could otherwise open this account.
    window.alert("You are still signed in. Check your connection and sign out again.");
    return;
  }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load is the point
  window.location.assign("/apply/login");
}

type View = { name: "loading" | "closed" | "failed" } | { name: "ready"; session: Session };

/** Shows its children to signed-in people and sends everyone else to the sign-in page. */
export function RequireSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ name: "loading" });

  useEffect(() => {
    void auth.session().then(({ data, error }) => {
      if (error) setView({ name: error.code === "PORTAL_NOT_READY" ? "closed" : "failed" });
      else if (data?.user) setView({ name: "ready", session: { db: dataClient(), user: data.user } });
      else router.replace("/apply/login");
    });
  }, [router]);

  if (view.name === "ready") return <SessionContext value={view.session}>{children}</SessionContext>;
  if (view.name === "loading") return <Loading label="Checking your account…" />;
  if (view.name === "closed") return <PortalUnavailable />;
  return <LoadProblem title="We could not check your account" onRetry={() => window.location.reload()} />;
}

/** Shown while the server has no database settings. .env.example lists them. */
export function PortalUnavailable() {
  return (
    <div className="mx-auto w-full max-w-xl p-5 py-16">
      <Notice tone="warning" title="Online applications are not open yet">
        <p>To apply now, write to <a className="text-link" href={`mailto:${seminary.admissionsEmail}`}>{seminary.admissionsEmail}</a>.</p>
      </Notice>
    </div>
  );
}

/** A whole page that could not be loaded, with a way to try again. */
export function LoadProblem({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-4 p-5 py-16">
      <Notice tone="error" title={title}><p>Check your connection and try again. Saved answers are safe.</p></Notice>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p role="status" className="p-10 text-center text-muted">{label}</p>;
}
