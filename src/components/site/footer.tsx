import Link from "next/link";
import { Crest } from "@/components/ui/crest";
import { Lattice } from "@/components/ui/lattice";
import { mainNavigation, seminary } from "@/content/site";

const pages = mainNavigation.flatMap((item) => ("href" in item ? [item] : item.children));
const linkClass = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

export function Footer() {
  return (
    <footer className="no-print on-crest bg-crest-deep text-white">
      <div className="h-8 text-gold"><Lattice /></div>
      <div className="page-width grid gap-10 py-12 md:grid-cols-[1.3fr_1.3fr_1fr]">
        <div className="flex items-start gap-4">
          <Crest size={72} />
          <div>
            <p className="font-display text-xl leading-snug">{seminary.name}</p>
            <p className="mt-1 text-white/85">{seminary.campus}, Cameroon</p>
            <p className="mt-4 text-white/85">{seminary.motto} <span className="whitespace-nowrap">(2 Corinthians 5:18–20)</span></p>
          </div>
        </div>
        <nav aria-label="Footer">
          <ul className="gap-x-8 sm:columns-2">
            {pages.map((page) => <li key={page.href}><Link href={page.href} className={linkClass}>{page.label}</Link></li>)}
          </ul>
        </nav>
        <ul>
          <li><Link href="/apply" className={linkClass}>Apply or sign in</Link></li>
          <li><a href={`mailto:${seminary.admissionsEmail}`} className={linkClass}>{seminary.admissionsEmail}</a></li>
          <li><a href={`mailto:${seminary.generalEmail}`} className={linkClass}>{seminary.generalEmail}</a></li>
          <li><a href={seminary.nduCampusUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>Ndu Campus website</a></li>
          <li><Link href="/verify" className={linkClass}>Check a document</Link></li>
          <li><Link href="/privacy" className={linkClass}>Privacy notice</Link></li>
        </ul>
      </div>
    </footer>
  );
}
