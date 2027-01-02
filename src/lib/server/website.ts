import "server-only";
import type { CalendarEventRow, LibraryItemRow, NewsRow, PersonSection, SitePersonRow } from "@/lib/data/types";
import { query } from "./database";
import { env } from "./env";

/**
 * What the public pages show from the database: only published rows, and only these columns.
 * Null means that it could not be read. Before the database is set up, every list is empty.
 */
async function read<Row extends object>(sql: string, values: unknown[] = []): Promise<Row[] | null> {
  if (!env.databaseUrl()) return [];
  try {
    return await query<Row>(sql, values);
  } catch (error) {
    console.error("[website]", error instanceof Error ? error.message : "Unknown failure");
    return null;
  }
}

export type PublicPerson = Pick<SitePersonRow, "id" | "name" | "role" | "qualifications" | "bio" | "photo_id">;
export const publicPeople = (section: PersonSection) => read<PublicPerson>(
  "select id,name,role,qualifications,bio,photo_id from public.site_people where section=$1 and published order by position,name", [section]);

export type PublicNews = Pick<NewsRow, "slug" | "title" | "summary" | "body" | "photo_id" | "published_on">;
const newsColumns = "slug,title,summary,body,photo_id,published_on::text";
const newsIsOut = "published and published_on<=(now() at time zone 'Africa/Douala')::date";
export const publicNews = () => read<PublicNews>(`select ${newsColumns} from public.news_posts where ${newsIsOut} order by published_on desc,title limit 60`);
export const publicNewsPost = (slug: string) => read<PublicNews>(`select ${newsColumns} from public.news_posts where ${newsIsOut} and slug=$1`, [slug]);

export type PublicTerm = {
  calendar: string; start_month: number; end_month: number; description: string | null; year: string | null; year_starts: string | null; year_ends: string | null;
  term: string | null; starts_on: string | null; ends_on: string | null; registration_opens_on: string | null; registration_closes_on: string | null;
};
export const publicTerms = () => read<PublicTerm>(
  `select calendar.name as calendar,calendar.start_month,calendar.end_month,calendar.description,year.label as year,year.starts_on::text as year_starts,year.ends_on::text as year_ends,
     term.term,term.starts_on::text,term.ends_on::text,term.registration_opens_on::text,term.registration_closes_on::text
   from public.study_calendars calendar
   left join public.academic_years year on year.calendar_id=calendar.id and year.status='active'
   left join public.academic_terms term on term.academic_year_id=year.id
   order by calendar.created_at,calendar.id,term.term`);

export type PublicEvent = Pick<CalendarEventRow, "id" | "title" | "starts_on" | "ends_on" | "note"> & { calendar: string | null };
/** Events stay for 30 days after they end. */
export const publicEvents = () => read<PublicEvent>(
  `select event.id,event.title,event.starts_on::text,event.ends_on::text,event.note,calendar.name as calendar
   from public.calendar_events event left join public.study_calendars calendar on calendar.id=event.calendar_id
   where event.published and coalesce(event.ends_on,event.starts_on)>=current_date-30 order by event.starts_on,event.title limit 200`);

export type PublicLibraryItem = Omit<LibraryItemRow, "published">;
export const publicLibrary = () => read<PublicLibraryItem>("select id,title,author,kind,location,url from public.library_items where published order by title limit 2000");
export const libraryText = async () => (await read<{ value: string }>("select value from public.portal_settings where key='library_text'"))?.[0]?.value ?? "";
