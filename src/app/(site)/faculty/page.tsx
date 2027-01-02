import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { NothingYet } from "@/features/site/empty-page";
import { PeopleList } from "@/features/site/people-list";
import { publicPeople } from "@/lib/server/website";

export const revalidate = 60;
export const metadata: Metadata = { title: "Faculty", description: "The lecturers of Cameroon Baptist Theological Seminary, Kumba Campus." };

export default async function FacultyPage() {
  const people = await publicPeople("faculty");
  return (
    <>
      <PageHeader title="Faculty" intro="The lecturers who teach at the Kumba Campus." />
      <div className="page-width py-12 lg:py-16">
        {people?.length ? <PeopleList people={people} /> : <NothingYet failed={people === null} text="Our lecturers will be introduced here soon." />}
      </div>
    </>
  );
}
