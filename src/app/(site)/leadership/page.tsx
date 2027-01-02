import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { Photo } from "@/components/ui/photo";
import { leaderPhoto } from "@/content/photos";
import { PeopleList } from "@/features/site/people-list";
import { publicPeople } from "@/lib/server/website";

export const revalidate = 60;
export const metadata: Metadata = { title: "Leadership", description: "The people who lead Cameroon Baptist Theological Seminary, Kumba Campus." };

export default async function LeadershipPage() {
  const people = await publicPeople("leadership");
  return (
    <>
      <PageHeader title="Leadership" intro="The people who lead the Kumba Campus." />
      <div className="page-width py-12 lg:py-16">
        {people?.length ? <PeopleList people={people} /> : (
          // Until staff add the first person, the page shows what the home page already says.
          <div className="max-w-72">
            <Photo photo={leaderPhoto} className="aspect-[4/5] w-full rounded-card object-cover object-top" />
            <h2 className="mt-4 text-2xl">{leaderPhoto.caption}</h2>
            <p className="font-semibold text-crest">Deputy Provost and Head of Administration</p>
          </div>
        )}
      </div>
    </>
  );
}
