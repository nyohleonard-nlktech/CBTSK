import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { WithSectionNav } from "@/components/site/section-nav";
import { historySections, presidents } from "@/content/history";

export const metadata: Metadata = {
  title: "History",
  description: "How Cameroon Baptist Theological Seminary grew from fourteen students in Belo in 1947 to campuses in Ndu and Kumba.",
};

const slug = (title: string) => title.toLowerCase().replaceAll(" ", "-");
const sections = [
  ...historySections.map(({ title }) => ({ id: slug(title), label: title })),
  { id: "presidents", label: "Presidents of the Seminary" },
  { id: "two-campuses", label: "One seminary, two campuses" },
];

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="History" intro="From a small class in Belo in 1947 to one seminary on two campuses." />
      <WithSectionNav sections={sections}>
        {historySections.map(({ title, paragraphs }) => (
          <section key={title} id={slug(title)}>
            <h2 className="text-3xl">{title}</h2>
            {paragraphs.map((text) => <p key={text.slice(0, 40)} className="mt-4 max-w-[70ch] text-lg leading-relaxed">{text}</p>)}
          </section>
        ))}

        <section id="presidents">
          <h2 className="text-3xl">Presidents of the Seminary</h2>
          <ol className="mt-6 max-w-2xl">
            {presidents.map(({ name, start, end }) => (
              <li key={name} className="grid gap-x-6 border-t border-line py-4 sm:grid-cols-[9rem_1fr]">
                <span className="text-muted">{start} to {end ?? "present"}</span>
                <span className="font-semibold">{name}</span>
              </li>
            ))}
          </ol>
        </section>

        <section id="two-campuses">
          <h2 className="text-3xl">One seminary, two campuses</h2>
          <p className="mt-4 max-w-[70ch] text-lg leading-relaxed">
            A few years ago, the hierarchy of the CBC took a decision to have one seminary of the CBC operating on two campuses. With the ongoing harmonization program, CBTS is now led by one Provost and two Deputy Provosts.
          </p>
        </section>
      </WithSectionNav>
    </>
  );
}
