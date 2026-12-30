export type MenuItem = {
  label: string;
  href?: string;
  external?: boolean;
  children?: MenuItem[];
};

// Keep this navigation aligned with real routes. Items without a destination
// remain visible as disabled placeholders until the corresponding page exists.
export const menuItems: MenuItem[] = [
  {
    label: "About",
    children: [
      { label: "History", href: "/history" },
      { label: "Affirmation of Faith", href: "/affirmation-of-faith" },
      { label: "Philosophy", href: "/philosophy" },
      { label: "Core Values" },
      { label: "Leadership" },
      { label: "Faculty" },
      { label: "News" },
      { label: "Visit Campus" },
    ],
  },
  {
    label: "Academics",
    children: [
      { label: "Explore Degrees" },
      { label: "Catalogue" },
      { label: "Graduation Archive" },
      { label: "Sandwich Timetable" },
      { label: "Our Faculties" },
      { label: "Academic Calendar" },
      { label: "Accreditation and Affiliation" },
      { label: "Academic Transcript" },
    ],
  },
  { label: "Admissions", href: "/admissions" },
  {
    label: "Students",
    children: [
      { label: "Library" },
      { label: "Student Portal" },
      { label: "Women Training Centre" },
      { label: "Student Handbook" },
      { label: "Download Help Video" },
      { label: "Previous Registration" },
    ],
  },
  {
    label: "News",
    children: [{ label: "Newsletter" }],
  },
  { label: "Distance Learning Centre" },
  { label: "Give" },
];
