import { z } from "zod";

/*
 * Checks that run in the browser so applicants see mistakes next to the field.
 * complete_application_step() in the database repeats every rule that matters.
 */

const required = (message: string) => z.string(message).trim().min(1, message);
const optional = z.string().trim().optional().default("");
const phone = z.string("Enter a phone number.").trim().regex(/^\+?[\d\s()-]{8,20}$/, "Enter a phone number, for example +237 6 12 34 56 78.");
const thisYear = new Date().getFullYear();
const wholeNumber = (message: string, min: number, max: number) =>
  z.coerce.number(message).int(message).min(min, message).max(max, message);
/** An empty box must not count as zero. */
const enteredNumber = (message: string, min: number, max: number) =>
  z.preprocess((value) => (value === "" || value == null ? undefined : value), wholeNumber(message, min, max));

export const courseSchema = z.object({
  programme_id: required("Choose a programme."),
  campus_id: required("Choose a campus."),
  calendar_id: optional,
});

export const educationSchema = z.object({
  entries: z.array(z.object({
    institution: required("Enter the school or institution."),
    qualification: required("Enter the qualification."),
    year: enteredNumber(`Enter a year between 1950 and ${thisYear}.`, 1950, thisYear),
    grade: required("Enter the grade or result."),
  })).min(1, "Add at least one qualification."),
});

export const personalSchema = z.object({
  first_name: required("Enter your first name."),
  last_name: required("Enter your last name."),
  date_of_birth: required("Enter your date of birth.").refine((value) => new Date(value) < new Date(), "Date of birth must be in the past."),
  gender: required("Choose one."),
  nationality: required("Enter your nationality."),
  id_card_number: required("Enter your ID card number."),
  address: required("Enter your address."),
  phone,
  emergency_contact: required("Enter a name and phone number."),
});

export const maritalSchema = z.object({
  status: required("Choose one."),
  spouse_name: optional,
}).refine((value) => value.status !== "Married" || value.spouse_name, { path: ["spouse_name"], message: "Enter your spouse’s name." });

export const financeSchema = z.object({
  source: required("Choose how your studies will be paid for."),
  sponsor_name: optional,
  sponsor_contact: optional,
});

export const experienceSchema = z.object({
  testimony: required("Write your testimony."),
  call_to_ministry: required("Describe your call to ministry."),
  church: required("Enter your church."),
  pastor: required("Enter your pastor’s name."),
  years: enteredNumber("Enter the number of years, for example 4.", 0, 100),
  baptism: required("Say when and where you were baptised."),
});

export const ministrySchema = z.object({
  areas: z.preprocess((value) => (Array.isArray(value) ? value : []), z.array(z.string()).min(1, "Choose at least one area.")),
  notes: optional,
});

export const pledgeSchema = z.object({
  agreed: z.literal(true, "Tick the box to agree to the pledge."),
  signature: required("Type your full name."),
});

/** Field names in the order the forms ask for them. The database stores answers in no useful order. */
export const answerOrder: string[] = [
  ...Object.keys(educationSchema.shape.entries.element.shape),
  ...Object.keys(personalSchema.shape),
  ...Object.keys(maritalSchema.shape),
  ...Object.keys(financeSchema.shape),
  ...Object.keys(experienceSchema.shape),
  ...Object.keys(ministrySchema.shape),
  ...Object.keys(pledgeSchema.shape),
];

export const refereesSchema = z.object({
  referees: z.array(z.object({
    kind: required("Choose who this person is."),
    name: required("Enter the referee’s name."),
    email: z.string().trim().email("Enter a valid email address."),
    phone,
  })).min(1, "Add at least one referee.").superRefine((referees, context) => {
    referees.forEach(({ email }, index) => {
      const first = referees.findIndex((other) => other.email.toLowerCase() === email.toLowerCase());
      if (email && first < index) context.addIssue({ code: "custom", path: [index, "email"], message: "Each referee needs a different email address." });
    });
  }),
});

const password = z.string().min(10, "Use at least 10 characters.").max(128, "Use up to 128 characters.");
const code = z.string().trim().regex(/^\d{6}$/, "Enter the 6 digits from the email.");

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z.object({
  first_name: required("Enter your first name."),
  last_name: required("Enter your last name."),
  email: z.string().trim().email("Enter a valid email address."),
  password,
  consent: z.literal(true, "Tick the box to continue."),
});

export const forgotPasswordSchema = z.object({ email: z.string().trim().email("Enter a valid email address.") });

export const confirmEmailSchema = z.object({ code });
export const resetPasswordSchema = z.object({ code, password });
