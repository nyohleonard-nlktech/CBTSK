import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/site/page-header";
import { WithSectionNav } from "@/components/site/section-nav";
import { ButtonLink } from "@/components/ui/button";
import {
  addDropText, applicationProcedure, distanceLearningTexts, lateRegistrationTexts, matriculationStatements,
  registrationCopiesNote, registrationProcedures,
} from "@/content/admissions";
import { Requirements } from "@/features/site/requirements";

export const metadata: Metadata = {
  title: "Admissions and registration",
  description: "Entry requirements for the Diploma, B.A. and M.A. at CBTS, how to apply, and how registration and matriculation work.",
};

const sections = [
  { id: "introduction", label: "Who we look for" },
  { id: "requirements", label: "Entry requirements" },
  { id: "procedure", label: "How to apply" },
  { id: "conduct", label: "Student conduct" },
  { id: "registration", label: "Registration" },
  { id: "late-registration", label: "Late registration" },
  { id: "add-drop", label: "Adding or dropping a course" },
  { id: "distance-learning", label: "Distance Learning Centres" },
  { id: "matriculation", label: "Matriculation" },
];

const lateStages = [
  { when: "Days 1 and 2", what: "Registration is open" },
  { when: "After day 2", what: "A penalty applies" },
  { when: "Second week", what: "The penalty doubles" },
  { when: "End of week 2", what: "You are considered withdrawn" },
];

export default function AdmissionsPage() {
  return (
    <>
      <PageHeader title="Admissions and registration" intro="Check what you need, then apply online.">
        <ButtonLink href="/apply" tone="gold">Start your application</ButtonLink>
      </PageHeader>
      <WithSectionNav sections={sections}>
        <Section id="introduction">
          <Text large>The Cameroon Baptist Theological Seminary looks for students who are growing in grace and knowledge of Christ (2 Pet. 3:18) and who have a heart for being part of building God’s Kingdom through the proclamation of the gospel at any cost. A student’s file will not be treated until all the required information is submitted.</Text>
        </Section>

        <Section id="requirements">
          <Text>Before admission into CBTS, all the admission requirements must be fulfilled.</Text>
          <div className="mt-6"><Requirements /></div>
        </Section>

        <Section id="procedure">
          <Text>The application process provides the Senate with adequate information about the applicant to aid in deciding whether the applicant is qualified to fulfill the study requirements at CBTS.</Text>
          <ul className="mt-4 max-w-[70ch] list-disc space-y-3 pl-6 marker:text-crest">
            {applicationProcedure.map((text) => <li key={text}>{text}</li>)}
          </ul>
        </Section>

        <Section id="conduct">
          <Text>Students are admitted into CBTS with the understanding that he or she will adhere to the school’s character, statutes, ordinances, regulations, rules, and by-laws, as well as enjoy privileges offered by the school.</Text>
          <Text>The Seminary expects students, both on and off campus, to conduct their lives in a manner worthy of the gospel of Christ (Phil 1:27). Students will seek to be moral, ethical, and lawful in their conduct both on and off campus. The school reserves the right to withdraw admission for conduct which is contrary to the objectives of CBTS and the Cameroon Baptist Convention.</Text>
        </Section>

        <Section id="registration">
          <Text>Every semester begins with registration which goes on for the first two days. Each student registers in person with all the necessary documents required by the institution.</Text>
          {registrationProcedures.map(({ label, body }) => (
            <div key={label} className="mt-8 border-l-4 border-gold pl-5 sm:pl-8">
              <h3 className="text-2xl">{label}</h3>
              <Text>{body}</Text>
            </div>
          ))}
          <div className="mt-8"><Text>{registrationCopiesNote}</Text></div>
        </Section>

        <Section id="late-registration">
          <ol className="mb-6 mt-6 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
            {lateStages.map(({ when, what }) => (
              <li key={when} className="bg-white p-5"><strong className="block text-crest">{when}</strong>{what}</li>
            ))}
          </ol>
          {lateRegistrationTexts.map((text) => <Text key={text}>{text}</Text>)}
        </Section>

        <Section id="add-drop">
          <Text>This applies to the B.A. and above.</Text>
          <Text>{addDropText}</Text>
        </Section>

        <Section id="distance-learning">
          {distanceLearningTexts.map((text) => <Text key={text}>{text}</Text>)}
        </Section>

        <Section id="matriculation">
          {matriculationStatements.map((text) => <Text key={text}>{text}</Text>)}
        </Section>
      </WithSectionNav>
    </>
  );
}

/** A section whose heading is its label in the side list, so the two always match. */
function Section({ id, children }: { id: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-3xl">{sections.find((section) => section.id === id)?.label}</h2>
      {children}
    </section>
  );
}

function Text({ large = false, children }: { large?: boolean; children: ReactNode }) {
  return <p className={`mt-4 max-w-[70ch] leading-relaxed ${large ? "text-lg" : ""}`}>{children}</p>;
}
