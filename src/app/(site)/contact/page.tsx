import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { Photo } from "@/components/ui/photo";
import { campusSignPhoto } from "@/content/photos";
import { seminary } from "@/content/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Email the admissions office or the general office of Cameroon Baptist Theological Seminary, Kumba Campus.",
};

const contacts = [
  { title: "Admissions", text: "Programmes, entry requirements, or help with your online application.", email: seminary.admissionsEmail, subject: "Admissions question" },
  { title: "General office", text: "Visits, church partnerships and everything else.", email: seminary.generalEmail, subject: "Question for the seminary" },
];

export default function ContactPage() {
  return (
    <>
      <PageHeader title="Contact" intro="Write to the office that can help you." />
      <div className="page-width grid gap-12 py-12 md:grid-cols-2 lg:gap-20 lg:py-16">
        <div className="space-y-10">
          {contacts.map(({ title, text, email, subject }) => (
            <section key={title}>
              <h2 className="text-2xl">{title}</h2>
              <p className="mt-2 text-muted">{text}</p>
              <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className="text-link inline-flex min-h-11 items-center break-all text-lg">{email}</a>
            </section>
          ))}
          <section>
            <h2 className="text-2xl">Ndu Campus</h2>
            <p className="mt-2 text-muted">CBTS is one seminary on two campuses. The Ndu Campus has its own website.</p>
            <a href={seminary.nduCampusUrl} target="_blank" rel="noopener noreferrer" className="text-link inline-flex min-h-11 items-center text-lg">Visit the Ndu Campus website</a>
          </section>
        </div>
        <figure>
          <Photo photo={campusSignPhoto} className="w-full rounded-card" />
          <figcaption className="mt-2 text-muted">Look for this sign on the academic complex in Kumba.</figcaption>
        </figure>
      </div>
    </>
  );
}
