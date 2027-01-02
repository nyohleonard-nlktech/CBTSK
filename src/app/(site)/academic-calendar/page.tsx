import type { Metadata } from "next";
import { PageHeader } from "@/components/site/page-header";
import { NothingYet } from "@/features/site/empty-page";
import { formatCalendar, formatDate, formatTerm } from "@/lib/format";
import { publicEvents, publicTerms, type PublicTerm } from "@/lib/server/website";

export const revalidate = 60;
export const metadata: Metadata = { title: "Academic calendar", description: "Study periods, semesters, registration dates and events at CBTS Kumba." };

const between = (from: string | null, to: string | null) => (from && to ? `${formatDate(from)} to ${formatDate(to)}` : from ? `From ${formatDate(from)}` : to ? `Until ${formatDate(to)}` : "To be announced");

export default async function AcademicCalendarPage() {
  const [terms, events] = await Promise.all([publicTerms(), publicEvents()]);
  const calendars = [...new Set(terms?.map(({ calendar }) => calendar) ?? [])].map((name) => terms!.filter((row) => row.calendar === name));
  return (
    <>
      <PageHeader title="Academic calendar" intro="When each study period runs, when to register, and what is coming up." />
      <div className="page-width space-y-14 py-12 lg:py-16">
        {calendars.length === 0 && <NothingYet failed={terms === null} text="The dates will appear here soon." />}
        {calendars.map((rows) => <StudyPeriod key={rows[0].calendar} rows={rows} />)}
        <section aria-labelledby="events-title">
          <h2 id="events-title" className="text-3xl">Events</h2>
          <div className="mt-6 max-w-4xl">
            {!events?.length ? <NothingYet failed={events === null} text="No events are planned yet." /> : (
              <ol className="divide-y divide-line border-y border-line">
                {events.map((event) => (
                  <li key={event.id} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[16rem_1fr]">
                    <p className="text-muted">{event.ends_on && event.ends_on !== event.starts_on ? between(event.starts_on, event.ends_on) : formatDate(event.starts_on)}</p>
                    <div>
                      <h3 className="text-xl">{event.title}</h3>
                      {event.calendar && <p className="text-muted">For {event.calendar} students</p>}
                      {event.note && <p className="mt-1 whitespace-pre-wrap">{event.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function StudyPeriod({ rows }: { rows: PublicTerm[] }) {
  const [first] = rows;
  const terms = rows.filter(({ term }) => term !== null);
  return (
    <section>
      <h2 className="text-3xl">{formatCalendar({ name: first.calendar, start_month: first.start_month, end_month: first.end_month })}</h2>
      {first.description && <p className="mt-2 max-w-[70ch] text-lg">{first.description}</p>}
      {first.year && <p className="mt-2 text-lg text-muted">{first.year}{(first.year_starts || first.year_ends) && `: ${between(first.year_starts, first.year_ends)}`}</p>}
      {terms.length === 0 ? <p className="mt-4 text-muted">The semester dates will be announced.</p> : (
        <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {terms.map((term) => (
            <li key={term.term} className="card p-5">
              <h3 className="text-xl">{formatTerm(term.term!)}</h3>
              <dl className="mt-3 space-y-3">
                <div><dt className="text-muted">Classes</dt><dd className="font-semibold">{between(term.starts_on, term.ends_on)}</dd></div>
                <div><dt className="text-muted">Course registration</dt><dd className="font-semibold">{between(term.registration_opens_on, term.registration_closes_on)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
