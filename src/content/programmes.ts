/** The published application fees, in CFA francs. The portal charges the amount set by staff in Settings. */
export const applicationFees = {
  diploma: 12_000,
  bachelor: 15_000,
  masters: 20_000,
  mastersExtension: 25_000,
} as const;

export type ProgrammeId = "diploma" | "ba" | "ma";

/** What a visitor may already have, and the programme it opens. Based on content/admissions.ts. */
export type StartingPoint = {
  id: string;
  label: string;
  programme: ProgrammeId;
  programmeName: string;
  explanation: string;
  fee: number;
};

export const startingPoints: StartingPoint[] = [
  {
    id: "o-levels",
    label: "Four GCE O Level papers, or equivalent",
    programme: "diploma",
    programmeName: "Diploma in Theology",
    explanation: "Four O Level papers meet the academic entry requirement. You will also sit an entrance exam and interview.",
    fee: applicationFees.diploma,
  },
  {
    id: "certificate",
    label: "Certificate of Theology (75% or higher) or Grade II Teacher’s Certificate",
    programme: "diploma",
    programmeName: "Diploma in Theology",
    explanation: "Either certificate can take the place of O Levels. You will also sit an entrance exam and interview.",
    fee: applicationFees.diploma,
  },
  {
    id: "a-levels",
    label: "Four O Level and two A Level papers, or equivalent",
    programme: "ba",
    programmeName: "Bachelor of Arts",
    explanation: "These papers meet the academic entry requirement. You will also sit a written exam and interview.",
    fee: applicationFees.bachelor,
  },
  {
    id: "degree",
    label: "A bachelor’s degree",
    programme: "ma",
    programmeName: "Master of Arts",
    explanation: "The programme takes two years if your degree is in theology, and three years if it is in another field.",
    fee: applicationFees.masters,
  },
];
