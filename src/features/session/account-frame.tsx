import Link from "next/link";
import type { ReactNode } from "react";
import { Crest } from "@/components/ui/crest";
import { Lattice } from "@/components/ui/lattice";
import { seminary } from "@/content/site";

/** The two-part page around sign-in, password and referee forms. */
export function AccountFrame({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_3rem_minmax(0,7fr)]">
      <header className="on-crest flex flex-col bg-crest-deep px-5 py-6 text-white sm:px-10 lg:px-12 lg:py-10">
        <Link href="/" className="flex items-center gap-3 self-start">
          <Crest size={48} />
          <span className="leading-tight"><span className="block font-display">{seminary.name}</span><span className="text-white/85">{seminary.campus}</span></span>
        </Link>
        <div className="my-auto max-w-md py-8 lg:py-16">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl">{title}</h1>
          <div className="mt-4 text-lg text-white/90">{text}</div>
        </div>
      </header>
      <div className="h-6 bg-crest-deep text-gold lg:h-auto"><Lattice /></div>
      <main id="main" className="px-5 py-10 sm:px-10 lg:grid lg:place-items-center lg:py-16"><div className="mx-auto w-full max-w-lg">{children}</div></main>
    </div>
  );
}
