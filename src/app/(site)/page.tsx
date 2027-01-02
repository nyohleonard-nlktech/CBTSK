import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Lattice } from "@/components/ui/lattice";
import { Photo } from "@/components/ui/photo";
import { historyMilestones } from "@/content/history";
import { campusPhoto, chapelPhotos, leaderPhoto } from "@/content/photos";
import { PhotoStrip } from "@/features/site/photo-strip";
import { ProgrammeFinder } from "@/features/site/programme-finder";

export default function HomePage() {
  return (
    <>
      <Hero />
      <FindYourProgramme />
      <HowToApply />
      <OurRoute />
      <ChapelLife />
      <Leadership />
    </>
  );
}

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="on-crest bg-crest-deep text-white lg:grid lg:min-h-[min(44rem,calc(100dvh-var(--header-height)))] lg:grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)]">
      <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:py-16 lg:pl-[max(1.25rem,calc((100vw-76rem)/2))] lg:pr-12">
        <h1 id="hero-title" className="text-[clamp(2.75rem,5vw,4.5rem)] leading-[1.06]">
          <span className="block">Formed for the Word.</span> <span className="block">Sent to serve.</span>
        </h1>
        <p className="mt-6 max-w-[34rem] text-lg text-white/90 sm:text-xl">
          Cameroon Baptist Theological Seminary trains pastors and Christian workers for the churches of Cameroon, Africa and beyond. Study with us in Kumba.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ButtonLink href="/apply" tone="gold" className="min-h-14 px-7 text-lg">Start your application</ButtonLink>
          <Link href="/admissions" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Read the entry requirements</Link>
        </div>
      </div>
      <div className="h-8 text-gold lg:h-auto"><Lattice /></div>
      <div className="relative">
        <Photo photo={campusPhoto} priority className="aspect-[4/3] w-full object-cover lg:absolute lg:inset-0 lg:aspect-auto lg:h-full" />
      </div>
    </section>
  );
}

function FindYourProgramme() {
  return (
    <section aria-labelledby="finder-title" className="bg-wash py-16 lg:py-24">
      <div className="page-width">
        <h2 id="finder-title" className="text-3xl sm:text-4xl">Find the programme you can enter</h2>
        <p className="mb-8 mt-3 max-w-prose text-lg text-muted">Choose your highest qualification to see where you can start.</p>
        <ProgrammeFinder />
      </div>
    </section>
  );
}

const applicationStages = [
  { title: "Create your account", text: "Use an email address you check often. You will need it to sign in." },
  { title: "Fill in your application", text: "Your answers save as you type, so you can stop and come back on any phone or computer." },
  { title: "Add your documents, referees and fee", text: "Upload clear photos or PDFs. We email your referees for you." },
  { title: "Submit and follow your status", text: "Sign in to see your exam details and the seminary’s decision." },
];

function HowToApply() {
  return (
    <section aria-labelledby="apply-title" className="py-16 lg:py-24">
      <div className="page-width grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <div>
          <h2 id="apply-title" className="text-3xl sm:text-4xl">Apply online, at your own pace</h2>
          <p className="mt-4 max-w-prose text-lg text-muted">You do not have to finish in one day. Start with what you have and add the rest later.</p>
          <ButtonLink href="/apply" className="mt-6">Open the application</ButtonLink>
        </div>
        <ol>
          {applicationStages.map((stage, index) => (
            <li key={stage.title} className="grid grid-cols-[3.5rem_1fr] gap-x-2 border-t border-line py-6 first:border-t-0 first:pt-0 last:pb-0">
              <span aria-hidden="true" className="font-display text-4xl leading-none text-crest">{index + 1}</span>
              <div>
                <h3 className="text-xl">{stage.title}</h3>
                <p className="mt-1.5 text-muted">{stage.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function OurRoute() {
  return (
    <section aria-labelledby="route-title" className="on-crest bg-crest-deep py-16 text-white lg:py-24">
      <div className="page-width">
        <h2 id="route-title" className="max-w-2xl text-3xl sm:text-4xl">From fourteen students in Belo to a campus in Kumba</h2>
        <ol className="mt-12 grid gap-0 md:grid-cols-4">
          {historyMilestones.map((stop) => (
            <li key={stop.place} className="relative border-l-2 border-gold pb-10 pl-7 last:pb-0 md:border-l-0 md:border-t-2 md:pb-0 md:pl-0 md:pr-8 md:pt-8">
              <span aria-hidden="true" className="absolute -left-[9px] top-1.5 size-4 rotate-45 bg-gold md:-top-[9px] md:left-0" />
              <h3 className="text-2xl">{stop.place}</h3>
              <p className="mt-1 font-bold text-gold">{stop.year}</p>
              <p className="mt-2 text-white/90">{stop.text}</p>
            </li>
          ))}
        </ol>
        <Link href="/history" className="mt-10 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Read the full history</Link>
      </div>
    </section>
  );
}

function ChapelLife() {
  return (
    <section aria-labelledby="chapel-title" className="py-16 lg:py-24">
      <div className="page-width mb-8">
        <h2 id="chapel-title" className="text-3xl sm:text-4xl">Learning and worship belong together</h2>
        <p className="mt-3 max-w-prose text-lg text-muted">Students and staff in chapel during the 2026/2027 orientation.</p>
      </div>
      <PhotoStrip photos={chapelPhotos} label="Chapel photos" />
    </section>
  );
}

function Leadership() {
  return (
    <section aria-labelledby="leader-title" className="bg-wash">
      <div className="page-width grid items-end gap-10 pt-16 md:grid-cols-[minmax(0,22rem)_1fr] lg:gap-20 lg:pt-20">
        <Photo photo={leaderPhoto} className="order-2 max-h-[34rem] w-full rounded-t-card object-cover object-top md:order-1" />
        <div className="order-1 md:order-2 md:self-center md:pb-16">
          <blockquote>
            <p className="font-display text-3xl leading-snug sm:text-4xl">“Now then we are ambassadors for Christ.”</p>
            <footer className="mt-3 text-muted">2 Corinthians 5:20 (KJV), the verse on our crest</footer>
          </blockquote>
          <div className="mt-10 border-t border-line pt-6">
            <h2 id="leader-title" className="text-2xl">Dr Chubuin Collins Kabeleh</h2>
            <p className="mt-1 text-lg text-muted">Deputy Provost and Head of Administration</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/affirmation-of-faith" tone="secondary">What we believe</ButtonLink>
              <ButtonLink href="/contact" tone="secondary">Contact the seminary</ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
