import { formatMoney } from "@/lib/format";
import { applicationFees, type ProgrammeId } from "./programmes";

export type AdmissionProgram = {
  id: ProgrammeId;
  label: string;
  intro?: string;
  leadIn: string;
  requirements: string[];
};

// The wording comes from the CBTS catalogue. "WVI" is not explained there, so it is kept as written.
export const admissionPrograms: AdmissionProgram[] = [
  {
    id: "ma",
    label: "Master of Arts",
    intro:
      "This is a three years program for holders of bachelors in non-theological fields seeking to further their studies in any of the options offered at CBTS. Such will need a years' worth of work to enable them gain the foundation for their studies raising their program to three years. Holders of bachelors in theological fields will have a direct two year program of study in their respective areas of specialization.",
    leadIn: "The following are required for admission into the MA program:",
    requirements: [
      "A completed application form (obtained from the Academic Office or from the website)",
      "Bachelor's degree from a recognized institution",
      "Sound Christian maturity and a sense of calling to serve the wider Church, in the form of a written Christian testimony",
      "Medical examination (forms from the Academic Office)",
      "Two colleagues' recommendations (forms from the Academic Office or CBTSK website)",
      "A Church leader's recommendation (forms from the Academic Office or CBTS website)",
      "Professional recommendation (forms from the Academic Office or online)",
      "Official transcripts or certificates from institutions previously attended.",
      `A non-refundable application fee of ${formatMoney(applicationFees.masters)} (internal students) or ${formatMoney(applicationFees.mastersExtension)} (Extension Center students)`,
      "Two colored passport-sized photos",
      "Marriage certificate (if married)",
      "Copy of ID card",
      "Written testimony of call into the ministry",
      "Curriculum Vitae",
    ],
  },
  {
    id: "ba",
    label: "Bachelor of Arts",
    leadIn: "The following requirements must be met to be considered for the B.A. program.",
    requirements: [
      'Four GCE "O" level papers or equivalent',
      'Two "A" level papers or equivalent',
      "Written examination administered by CBTS and interview",
      "Copy of ID Card",
      "Copy of Marriage Certificate (if married)",
      "Medical examination (forms from the Academic Office)",
      "Two colored passport-sized photos",
      "Recommendations Forms from Pastor, Church Association and Field",
      `A non-refundable application fee of ${formatMoney(applicationFees.bachelor)}`,
    ],
  },
  {
    id: "diploma",
    label: "Diploma",
    leadIn: "The following are required for admission into the Diploma program:",
    requirements: [
      'Four GCE "O" level papers (or equivalent), or a Certificate of Theology with a GPA of 75% and higher, or a Grade II Teacher\'s Certificate',
      "An entrance examination and interview from CBTS",
      "2 passport-sized photos",
      "Copy of birth certificate",
      "Copy of marriage certificate (if married)",
      "A definite call to further training in ministry",
      "Medical examination",
      "Recommendations from Pastor, Church, Association, and Field",
      `A non-refundable application fee of ${formatMoney(applicationFees.diploma)}`,
    ],
  },
];

export const applicationProcedure = [
  "The applicant must show evidence that he or she meets the academic standard required for admission into the program.",
  "The applicant must fulfill the character requirements as specified for the program in this catalogue.",
  "An applicant must complete and return all application forms along with the Recommendation Forms duly completed before the stated deadlines. All of these forms are available in the Academic Dean's office or in this catalogue (see the appropriate section of the Academic Programs section)",
];

export const registrationProcedures = [
  {
    label: "Undergraduate programs",
    body: "For all undergraduate programs (WVI, C. Th. & Dip. Th.) the General Registration Form (Form A) is filled according to the instructions provided in it. After all verifications of documents and payments, and the necessary signatures affixed, the Form A is then presented in the office of the Deputy Provost i/c Academics for the authentication of the student registration. Then the office issues a document authorizing the student to sit in class as well as share full rights and privileges as a student of CBTS for all returning students while the first year students will await matriculation.",
  },
  {
    label: "Graduate and post-graduate programs",
    body: "For all graduate and post graduate programs, each student registers with two forms (the General Registration Form – Form A and the Course Registration Form – Form B). Each student, using the Form B registers the courses assigned for the semester according to his or her concentration with the Concentration Advisor and the Academic office. Based on the credit hours registered, tuition is then calculated and filled in Form A for the rest of the registration process to follow as with the undergraduate programs.",
  },
];

export const registrationCopiesNote =
  "Upon completion of the registration process, three extra copies of the Form B will be made by the student and submitted at the Academic Secretariat for stamping. Each student keeps a copy while the Concentration Advisor, the Academic office, and the Bursary each keep a copy.";

export const addDropText =
  "Within the first week of classes, if a student must ADD or DROP a course, this will be done using the Add & Drop Form which must be attached to your Form B. The process followed will be the same as for the Form B.";

export const lateRegistrationTexts = [
  "Failure to register within the two days of registration results to a penalty which further doubles if one enters the second week before registering.",
  "Failure to register by the end of week two will be considered as withdrawal and the student will only be admitted by the following academic year. Such a student is advised to register as a part time student the following semester.",
];

export const distanceLearningTexts = [
  "Students of the DLCs can download, fill, scan and send their registration forms and or mail the hard copies to the Registrar, CBTS. These forms are obtainable from the CBTS Website. The students are expected to do a yearly registration as long as they are active students of the center.",
  "The DLC students can pay fees into the Student Account at any CBC Bursary and forward the receipt to the CBTS Bursary.",
];

export const matriculationStatements = [
  "This is the occasion in which all First year (New students) are officially accepted and integrated into the CBTS family and given full rights and privileges as students.",
  "At matriculation, every student makes a pledge to live by the standards of God's word and the rules and regulations of CBTS.",
  "Before matriculation, all students concerned must have fulfilled all registration formalities and presented all required documents otherwise, the set student forfeits his/her admission.",
];
