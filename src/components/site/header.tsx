"use client";

import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Crest } from "@/components/ui/crest";
import { mainNavigation, seminary } from "@/content/site";

const linkClass = "flex min-h-12 items-center rounded-control px-3 font-semibold hover:bg-crest-tint hover:text-crest aria-[current=page]:text-crest";

export function Header() {
  const pathname = usePathname();
  // Remounting on every page change closes any open menu.
  return <HeaderBar key={pathname} pathname={pathname} />;
}

function HeaderBar({ pathname }: { pathname: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  // Escape, or a press outside the header, closes whatever is open.
  useEffect(() => {
    const closeDropdowns = () => bar.current?.querySelectorAll("details").forEach((item) => { item.open = false; });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const openDropdown = bar.current?.querySelector<HTMLDetailsElement>("details[open]");
      openDropdown?.querySelector("summary")?.focus();
      closeDropdowns();
      setMenuOpen((open) => {
        if (open) menuButton.current?.focus();
        return false;
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && bar.current?.contains(event.target)) return;
      closeDropdowns();
      setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const current = (href: string) => (pathname === href ? "page" : undefined);

  return (
    <header ref={bar} className="no-print sticky top-0 z-40 border-b border-line bg-white">
      <div className="page-width flex h-[var(--header-height)] items-center justify-between gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-3 rounded-control">
          <Crest size={48} />
          <span className="min-w-0 leading-tight">
            <span className="block font-display text-[0.95rem] sm:text-lg">
              <span className="sm:hidden">CBTS</span>
              <span className="hidden sm:inline">{seminary.name}</span>
            </span>
            <span className="block text-sm text-muted">{seminary.campus}</span>
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {mainNavigation.map((item) => "href" in item ? (
            <Link key={item.label} href={item.href} aria-current={current(item.href)} className={linkClass}>{item.label}</Link>
          ) : (
            <details key={item.label} className="group relative">
              <summary className={`${linkClass} list-none gap-1 [&::-webkit-details-marker]:hidden`}>
                {item.label}
                <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="card absolute right-0 top-full mt-1 w-64 p-2 shadow-lg">
                {item.children.map((child) => (
                  <li key={child.href}><Link href={child.href} aria-current={current(child.href)} className={linkClass}>{child.label}</Link></li>
                ))}
              </ul>
            </details>
          ))}
          <ButtonLink href="/apply" className="ml-3">Apply or sign in</ButtonLink>
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <ButtonLink href="/apply" className="px-4">Apply</ButtonLink>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="grid size-12 place-items-center rounded-control border border-line-strong"
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav id="mobile-menu" aria-label="Main" hidden={!menuOpen} className="absolute inset-x-0 top-full max-h-[calc(100dvh-var(--header-height))] overflow-y-auto border-y border-line bg-white shadow-lg lg:hidden">
        <ul className="page-width divide-y divide-line py-2">
          {mainNavigation.map((item) => "href" in item ? (
            <li key={item.label}><Link href={item.href} aria-current={current(item.href)} className={linkClass}>{item.label}</Link></li>
          ) : (
            <li key={item.label} className="py-2">
              <p className="px-3 pt-2 text-sm text-muted">{item.label}</p>
              <ul>
                {item.children.map((child) => (
                  <li key={child.href}><Link href={child.href} aria-current={current(child.href)} className={linkClass}>{child.label}</Link></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
