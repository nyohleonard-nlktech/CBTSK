"use client";

import { Check, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Crest } from "@/components/ui/crest";
import { Modal } from "@/components/ui/modal";
import { signOut } from "@/features/session/session";
import { useApplication } from "./application-context";
import { findStep, stepGroups, stepPath } from "./steps";

const itemClass = "flex min-h-11 lg:min-h-9 items-center gap-3 rounded-control px-3 py-1.5 lg:py-1 leading-snug hover:bg-crest-tint aria-[current=page]:bg-crest aria-[current=page]:font-semibold aria-[current=page]:text-white";

/** The frame around every applicant page: top bar, section list and page content. */
export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Remember the page the menu was opened on: moving to another page closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-white">
        <div className="page-width flex min-h-16 items-center justify-between gap-3">
          <Link href="/apply/dashboard" className="flex items-center gap-3 font-display text-lg leading-tight">
            <Crest size={40} />
            <span>My application</span>
          </Link>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => void signOut()} className="hidden min-h-11 items-center gap-2 rounded-control px-3 font-semibold hover:bg-crest-tint sm:flex">
              <LogOut aria-hidden="true" className="size-5" />Sign out
            </button>
            <button type="button" onClick={() => setMenuOpenOn(pathname)} className="flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-3 font-semibold lg:hidden">
              <Menu aria-hidden="true" className="size-5" />Sections
            </button>
          </div>
        </div>
      </header>
      {menuOpenOn === pathname && (
        <Modal side title="Sections" onClose={() => setMenuOpenOn(null)}>
          <SectionList pathname={pathname} />
          <button type="button" onClick={() => void signOut()} className={`${itemClass} mt-4 w-full border-t border-line`}>
            <LogOut aria-hidden="true" className="size-5" />Sign out
          </button>
        </Modal>
      )}
      <div className="flex-1 bg-wash">
        <div className="page-width grid items-start gap-10 py-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:py-10">
          <aside className="no-print sticky top-24 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto lg:block">
            <SectionList pathname={pathname} />
          </aside>
          <main id="main" className="min-w-0">{children}</main>
        </div>
      </div>
    </>
  );
}

function SectionList({ pathname }: { pathname: string }) {
  const { isComplete, problemsIn, editable } = useApplication();
  const current = (path: string) => (pathname === path ? "page" : undefined);
  return (
    <nav aria-label="Application sections">
      <Link href="/apply/dashboard" aria-current={current("/apply/dashboard")} className={`${itemClass} font-semibold`}>Overview</Link>
      {stepGroups.map((group) => (
        <div key={group.title} className="mt-4 lg:mt-2">
          <p className="px-3 text-base text-muted">{group.title}</p>
          <ul>
            {group.steps.map((key) => (
              <li key={key}>
                <Link href={stepPath(key)} aria-current={current(stepPath(key))} className={itemClass}>
                  <StepMark complete={isComplete(key) && !(editable && problemsIn(key).length > 0)} />
                  {findStep(key)?.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** A filled tick for finished sections and an empty ring for the rest, with words for screen readers. */
export function StepMark({ complete }: { complete: boolean }) {
  return complete ? (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-white">
      <Check aria-hidden="true" className="size-4" strokeWidth={3} /><span className="sr-only">Complete: </span>
    </span>
  ) : (
    <span className="size-6 shrink-0 rounded-full border-2 border-line-strong bg-white"><span className="sr-only">Not complete: </span></span>
  );
}
