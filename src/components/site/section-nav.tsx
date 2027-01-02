"use client";

import { useEffect, useState } from "react";

type Section = { id: string; label: string };

/** Reports the last section whose heading has passed the upper part of the screen. */
function useCurrentSection(sections: Section[]): string {
  const [current, setCurrent] = useState(sections[0].id);
  useEffect(() => {
    const update = () => {
      const line = window.innerHeight * 0.35;
      const passed = sections.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setCurrent(passed.at(-1)?.id ?? sections[0].id);
    };
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [sections]);
  return current;
}

/** "On this page" links: a sticky side list on wide screens, a collapsed list on phones. */
export function SectionNav({ sections }: { sections: Section[] }) {
  const current = useCurrentSection(sections);
  const links = (
    <ul>
      {sections.map(({ id, label }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            aria-current={id === current ? "true" : undefined}
            className="flex min-h-11 items-center border-l-4 border-line py-1.5 pl-4 leading-snug text-muted hover:text-crest aria-[current=true]:border-crest aria-[current=true]:font-bold aria-[current=true]:text-crest"
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="no-print">
      <details className="card lg:hidden">
        <summary className="min-h-12 px-4 py-3 font-semibold">On this page</summary>
        <nav aria-label="On this page" className="px-4 pb-4">{links}</nav>
      </details>
      <nav aria-label="On this page" className="sticky top-[calc(var(--header-height)+2rem)] hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block">{links}</nav>
    </div>
  );
}

/** Page body with the section links beside the content. */
export function WithSectionNav({ sections, children }: { sections: Section[]; children: React.ReactNode }) {
  return (
    <div className="page-width grid items-start gap-8 py-12 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16 lg:py-16 [&>:first-child]:lg:h-full">
      <SectionNav sections={sections} />
      <div className="min-w-0 space-y-16">{children}</div>
    </div>
  );
}
