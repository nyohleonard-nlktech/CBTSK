"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; label: string };
type TabsProps = { label: string; tabs: Tab[]; activeId: string; onChange: (id: string) => void; children: ReactNode };

/** Tabs that follow the standard keyboard pattern: arrow keys, Home and End move between them. */
export function Tabs({ label, tabs, activeId, onChange, children }: TabsProps) {
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const current = tabs.findIndex((tab) => tab.id === activeId);
    const target = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onChange(tabs[target].id);
    list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[target]?.focus();
  }

  return (
    <div>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap border-b border-line-strong">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`panel-${activeId}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`-mb-px min-h-12 border-b-4 px-4 font-semibold ${active ? "border-crest text-crest" : "border-transparent text-muted hover:text-ink"}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div id={`panel-${activeId}`} role="tabpanel" aria-labelledby={`tab-${activeId}`} className="pt-6">{children}</div>
    </div>
  );
}
