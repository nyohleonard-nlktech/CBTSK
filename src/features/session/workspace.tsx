"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Crest } from "@/components/ui/crest";
import { Notice } from "@/components/ui/notice";
import type { Role } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { homeFor, workplaces } from "./home";
import { Loading, LoadProblem, signOut, useSession } from "./session";

export type WorkspacePage = { href: `/${string}`; label: string };
type WorkspaceProps = {
  title: string;
  /** Who may enter. The database checks every request again. */
  roles: Role[];
  /** The menu for this person. A page that is not in it cannot be opened. */
  pagesFor: (roles: string[]) => WorkspacePage[];
  children: (roles: string[]) => ReactNode;
};

/** Checks the person's role, then draws the top bar and menu around the pages of one work area. */
export function Workspace({ title, roles, pagesFor, children }: WorkspaceProps) {
  const pathname = usePathname();
  const { db, user } = useSession();
  const mine = useQuery(useCallback(() => db.from("user_role_assignments").select("role_code").eq("user_id", user.id), [db, user.id]));

  if (mine.loading) return <Loading label="Checking your access…" />;
  if (!mine.data) return <LoadProblem title="Your access could not be checked" onRetry={() => void mine.reload()} />;
  const myRoles = mine.data.map(({ role_code }) => role_code);
  if (!roles.some((role) => myRoles.includes(role))) {
    return (
      <main id="main" className="mx-auto w-full max-w-xl space-y-4 p-5 py-16">
        <Notice tone="error" title={`${title}: no access`}><p>You are signed in as {user.email}. This account does not have the right role for this area.</p></Notice>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={homeFor(myRoles)}>Go to my page</ButtonLink>
          <Button tone="secondary" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </main>
    );
  }

  const pages = pagesFor(myRoles);
  const others = workplaces.filter((place) => !roles.some((role) => place.roles.includes(role)) && place.roles.some((role) => myRoles.includes(role)));
  return (
    <>
      <header className="no-print border-b border-line bg-white">
        <div className="page-width">
          <div className="flex flex-wrap items-center gap-x-4">
            <Link href={pages[0].href} className="mr-auto flex min-h-16 items-center gap-3 font-display text-lg"><Crest size={40} />{title}</Link>
            {others.map(({ path, label }) => <Link key={path} href={path} className="text-link inline-flex min-h-11 items-center">{label}</Link>)}
            <button type="button" onClick={() => void signOut()} className="min-h-11 rounded-control px-3 font-semibold hover:bg-crest-tint">Sign out</button>
          </div>
          <nav aria-label={title} className="-mx-3 flex flex-wrap">
            {pages.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="flex min-h-11 items-center whitespace-nowrap border-b-4 border-transparent px-2.5 pt-1 font-semibold text-muted hover:text-crest aria-[current=page]:border-crest aria-[current=page]:text-crest sm:px-3">{label}</Link>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1 bg-wash">
        <div className="page-width py-8 lg:py-10">
          {pages.some((page) => page.href === pathname) ? children(myRoles) : <Notice tone="warning"><p>Your account cannot open this page.</p></Notice>}
        </div>
      </main>
    </>
  );
}
