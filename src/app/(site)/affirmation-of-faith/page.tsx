import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { WithSectionNav } from "@/components/site/section-nav";
import { affirmation } from "@/content/affirmation";
import { CopyLinkButton } from "@/features/site/copy-link-button";

export const metadata: Metadata = {
  title: "Affirmation of Faith",
  description: "The articles of faith of Cameroon Baptist Theological Seminary, with their Scripture references.",
};

/** Article 4.2 is at #article-4-2. */
const anchor = (number: number | string) => `article-${String(number).replace(".", "-")}`;
const sections = affirmation.map(({ n, title }) => ({ id: anchor(n), label: `${n}. ${title}` }));

export default function AffirmationOfFaithPage() {
  return (
    <>
      <PageHeader title="Affirmation of Faith" intro="What the seminary believes and teaches, article by article." />
      <WithSectionNav sections={sections}>
        {affirmation.map((article) => (
          <article key={article.n} id={anchor(article.n)} className="max-w-[72ch]">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <h2 className="text-3xl">{article.n}. {article.title}</h2>
              <CopyLinkButton path={`/affirmation-of-faith#${anchor(article.n)}`} label={article.title} />
            </div>
            {article.body && <p className="mt-4 text-lg leading-relaxed">{article.body}</p>}
            {article.refs && <ScriptureReferences references={article.refs} />}
            {article.subs?.map((part) => (
              <section key={part.n} id={anchor(part.n)} className="mt-8 border-l-4 border-gold pl-5 sm:pl-8">
                <h3 className="text-2xl">{part.n} {part.title}</h3>
                <p className="mt-3 text-lg leading-relaxed">{part.body}</p>
                {part.refs && <ScriptureReferences references={part.refs} />}
              </section>
            ))}
          </article>
        ))}
      </WithSectionNav>
    </>
  );
}

function ScriptureReferences({ references }: { references: string }) {
  return (
    <details className="mt-3">
      <summary className="min-h-11 w-fit py-2 font-semibold text-crest">Scripture references</summary>
      <p className="break-words pb-2 text-muted">{references}</p>
    </details>
  );
}
