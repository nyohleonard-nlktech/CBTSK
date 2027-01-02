/** The sections of an application. The keys match application_step_progress.step_key in the database. */
export const applicationSteps = [
  { key: "pick_course", label: "Programme", summary: "Programme and campus" },
  { key: "education", label: "Education", summary: "Schools and qualifications" },
  { key: "personal_information", label: "Personal details", summary: "Identity and contact details" },
  { key: "marital_status", label: "Marital status", summary: "Decides which documents you need" },
  { key: "finance", label: "Finance", summary: "How your studies will be paid for" },
  { key: "christian_experience", label: "Christian experience", summary: "Your testimony and church life" },
  { key: "ministerial_interest", label: "Ministry interests", summary: "Where you hope to serve" },
  { key: "pledge", label: "Pledge", summary: "Read and sign" },
  { key: "referees", label: "Referees", summary: "People who can recommend you" },
  { key: "credential_uploads", label: "Documents", summary: "Certificates, ID and photos" },
  { key: "medical_clearance", label: "Medical form", summary: "Completed by a doctor" },
  { key: "payment", label: "Application fee", summary: "Online or at the bursary" },
  { key: "entrance_exam", label: "Entrance exam", summary: "Arranged by the seminary" },
] as const;

export type StepKey = (typeof applicationSteps)[number]["key"];

/** The same sections, grouped the way applicants see them. */
export const stepGroups: { title: string; steps: StepKey[] }[] = [
  { title: "Your studies", steps: ["pick_course", "education"] },
  { title: "About you", steps: ["personal_information", "marital_status", "finance"] },
  { title: "Faith and calling", steps: ["christian_experience", "ministerial_interest", "pledge"] },
  { title: "Supporting evidence", steps: ["referees", "credential_uploads", "medical_clearance"] },
  { title: "Fee and exam", steps: ["payment", "entrance_exam"] },
];

export function findStep(key: string) {
  return applicationSteps.find((step) => step.key === key);
}

export function stepPath(key: StepKey): `/${string}` {
  return `/apply/step/${key}`;
}

/** The first unfinished section after `current`, going round to the start; null when all are done. */
export function nextIncompleteStep(current: StepKey | null, isComplete: (key: StepKey) => boolean): StepKey | null {
  const start = applicationSteps.findIndex((step) => step.key === current) + 1;
  const ordered = [...applicationSteps.slice(start), ...applicationSteps.slice(0, start)];
  // The exam is arranged by staff, so it is never the applicant's next task.
  return ordered.find((step) => step.key !== current && step.key !== "entrance_exam" && !isComplete(step.key))?.key ?? null;
}
