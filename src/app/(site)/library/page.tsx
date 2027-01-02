import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { NothingYet } from "@/features/site/empty-page";
import { LibrarySearch } from "@/features/site/library-search";
import { libraryText, publicLibrary } from "@/lib/server/website";

export const revalidate = 60;
export const metadata: Metadata = { title: "Library", description: "Books, journals, theses and online resources at the CBTS Kumba library." };

export default async function LibraryPage() {
  const [items, text] = await Promise.all([publicLibrary(), libraryText()]);
  return (
    <>
      <PageHeader title="Library" intro="Find books, journals, theses and online resources." />
      <div className="page-width space-y-12 py-12 lg:py-16">
        {text && <p className="max-w-[70ch] whitespace-pre-wrap text-lg leading-relaxed">{text}</p>}
        <section aria-labelledby="catalogue-title" className="space-y-6">
          <h2 id="catalogue-title" className="text-3xl">Catalogue</h2>
          {items?.length ? <LibrarySearch items={items} /> : <NothingYet failed={items === null} text="The catalogue is not online yet." />}
        </section>
      </div>
    </>
  );
}
