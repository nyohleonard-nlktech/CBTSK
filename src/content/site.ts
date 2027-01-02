/** Facts about the seminary that appear in more than one place. Change them here only. */
export const seminary = {
  name: "Cameroon Baptist Theological Seminary",
  campus: "Kumba Campus",
  motto: "Ambassadors for Christ",
  generalEmail: "info@cbts.edu.cm",
  admissionsEmail: "admissions@cbts.edu.cm",
  nduCampusUrl: "https://cbtsn.net/",
} as const;

export type NavigationItem = { label: string; href: string } | { label: string; children: { label: string; href: string }[] };

/** Only pages that exist belong here; tests/site.test.mjs checks every link. */
export const mainNavigation: NavigationItem[] = [
  {
    label: "About",
    children: [
      { label: "Leadership", href: "/leadership" },
      { label: "History", href: "/history" },
      { label: "Educational philosophy", href: "/philosophy" },
      { label: "Affirmation of Faith", href: "/affirmation-of-faith" },
    ],
  },
  { label: "Admissions", href: "/admissions" },
  {
    label: "Academics",
    children: [
      { label: "Academic calendar", href: "/academic-calendar" },
      { label: "Faculty", href: "/faculty" },
      { label: "Library", href: "/library" },
    ],
  },
  { label: "News", href: "/news" },
  { label: "Contact", href: "/contact" },
];
