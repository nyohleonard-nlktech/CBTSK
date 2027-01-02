import type { ReactNode } from "react";
import { Lattice } from "@/components/ui/lattice";

/** The title band at the top of every public page except the home page. */
export function PageHeader({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="on-crest relative overflow-hidden bg-crest-deep text-white">
      <div className="absolute inset-y-0 right-0 hidden w-40 text-gold md:block"><Lattice /></div>
      <div className="page-width py-12 md:py-16">
        <div className="max-w-3xl md:pr-24">
          <h1 className="text-4xl md:text-5xl">{title}</h1>
          {intro && <p className="mt-4 text-lg text-white/90">{intro}</p>}
          {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
        </div>
      </div>
    </header>
  );
}
