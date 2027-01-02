import type { PublicPerson } from "@/lib/server/website";

const initials = (name: string) => name.replace(/^(Rev|Dr|Prof|Mr|Mrs|Ms|Pastor)\.?\s+/gi, "").split(/\s+/).map((word) => word[0]).slice(0, 2).join("").toUpperCase();

export function PeopleList({ people }: { people: PublicPerson[] }) {
  return (
    <ul className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {people.map((person) => (
        <li key={person.id}>
          <PersonPhoto person={person} />
          <h2 className="mt-4 text-2xl">{person.name}</h2>
          <p className="font-semibold text-crest">{person.role}</p>
          {person.qualifications && <p className="text-muted">{person.qualifications}</p>}
          {person.bio && <p className="mt-2 whitespace-pre-wrap">{person.bio}</p>}
        </li>
      ))}
    </ul>
  );
}

function PersonPhoto({ person }: { person: PublicPerson }) {
  const shape = "aspect-[4/5] w-full max-w-72 rounded-card";
  if (!person.photo_id) return <div aria-hidden="true" className={`${shape} grid place-items-center bg-crest-tint font-display text-6xl text-crest`}>{initials(person.name)}</div>;
  // eslint-disable-next-line @next/next/no-img-element -- the photo is already made small when staff upload it
  return <img src={`/api/site/photos/${person.photo_id}`} alt={person.name} loading="lazy" className={`${shape} object-cover`} />;
}
