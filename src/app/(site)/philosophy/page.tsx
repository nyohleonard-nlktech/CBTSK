import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { WithSectionNav } from "@/components/site/section-nav";
import { evaluationAreas, objectives } from "@/content/philosophy";

export const metadata: Metadata = {
  title: "Educational philosophy",
  description: "How CBTS trains students to grow spiritually, culturally, intellectually and vocationally, and how that growth is evaluated.",
};

const sections = [
  { id: "objectives", label: "Objectives" },
  ...evaluationAreas.map(({ id, title }) => ({ id, label: `Evaluation: ${title}` })),
];

export default function PhilosophyPage() {
  return (
    <>
      <PageHeader title="Educational philosophy" intro="Training at CBTS integrates both theory and practice at all levels." />
      <WithSectionNav sections={sections}>
        <section id="objectives">
          <h2 className="text-3xl">Objectives</h2>
          <p className="mt-4 max-w-[70ch] text-lg leading-relaxed">
            The following general objectives are designed to define the scope and purpose of the programs offered by the Seminary. The Seminary exists to provide biblical, theological, historical, and practical training in Christian ministry for pastors, administrators, chaplains, theological teachers, and other Christian workers within the Cameroon, Africa and beyond. Graduation from this institution should enable a student to demonstrate growth and development:
          </p>
          <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {objectives.map(({ title, body }) => (
              <div key={title} className="border-t-4 border-gold pt-4">
                <dt className="font-display text-2xl text-crest">{title}</dt>
                <dd className="mt-2">{body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="evaluation-title" className="space-y-10">
          <h2 id="evaluation-title" className="text-3xl">How we evaluate these objectives</h2>
          {evaluationAreas.map(({ id, title, body, activities }) => (
            <section key={id} id={id} className="max-w-[70ch]">
              <h3 className="text-2xl">{title}</h3>
              <p className="mt-3 text-lg leading-relaxed">{body}</p>
              {activities && (
                <ul className="mt-4 list-disc pl-6 marker:text-crest">
                  {activities.map((activity) => <li key={activity}>{activity}</li>)}
                </ul>
              )}
            </section>
          ))}
        </section>
      </WithSectionNav>
    </>
  );
}
