export type EmailData = Record<string, unknown>;
export type Email = { subject: string; text: string };

const statusText: Record<string, string> = {
  under_review: "Your application is now being reviewed. There is nothing you need to do.",
  awaiting_information: "The seminary has returned your application because something needs your attention. Make the change, then submit it again.",
  admitted: "Congratulations. You have been admitted. The admissions office will tell you how to register.",
  waitlisted: "You are on the waiting list. We will write to you if a place opens.",
  rejected: "We are sorry. You were not admitted this time.",
};

const formatDateTime = (value: unknown) => new Date(String(value)).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Douala" });

const formatDay = (value: unknown) => new Date(String(value)).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });
const formatAmount = (value: unknown) => `${Number(value).toLocaleString("en-GB")} CFA`;

/** Turns a queued email into words. The names match template_key in the email_outbox table. */
const templates: Record<string, (data: EmailData, site: string) => Email> = {
  application_submitted: (data, site) => ({
    subject: "We have received your application",
    text: `Dear ${data.name},\n\nThank you. Your application ${data.number} has been submitted.\n\nFollow its progress here:\n${site}/apply/dashboard`,
  }),
  status_changed: (data, site) => ({
    subject: `News about your application ${data.number}`,
    text: `Dear ${data.name},\n\n${statusText[String(data.status)]}${data.note ? `\n\nMessage from the seminary:\n${data.note}` : ""}\n\nSee your application here:\n${site}/apply/dashboard`,
  }),
  exam_scheduled: (data, site) => ({
    subject: "Your entrance exam",
    text: `Dear ${data.name},\n\nYou have a place in this entrance exam:\n\n${data.exam}\n${formatDateTime(data.starts_at)} (Cameroon time)\n${data.location ?? "The place will be announced."}\n\nBring your ID card. You can always find these details here:\n${site}/apply/step/entrance_exam`,
  }),
  exam_changed: (data, site) => ({
    subject: "Your entrance exam has changed",
    text: `Dear ${data.name},\n\nThe details of your entrance exam have changed. They are now:\n\n${data.exam}\n${formatDateTime(data.starts_at)} (Cameroon time)\n${data.location ?? "The place will be announced."}\n\nYou can always find these details here:\n${site}/apply/step/entrance_exam`,
  }),
  exam_cancelled: (data) => ({
    subject: "Your entrance exam is cancelled",
    text: `Dear ${data.name},\n\nThis entrance exam will not take place:\n\n${data.exam}\n${formatDateTime(data.starts_at)} (Cameroon time)\n\nWe will write to you when there is a new date.`,
  }),
  payment_received: (data, site) => ({
    subject: "Application fee received",
    text: `Dear ${data.name},\n\nWe have received ${formatAmount(data.amount)} for application ${data.number}.\nInvoice: ${data.invoice}\n\nContinue your application here:\n${site}/apply/dashboard`,
  }),
  student_enrolled: (data, site) => ({
    subject: "Welcome to CBTS",
    text: `Dear ${data.name},\n\nYou are now enrolled as a student. Your matricule is ${data.matricule}. Keep it safe.\n\nYour student account shows your timetable, results and school fees. Sign in with the same email and password:\n${site}/student`,
  }),
  student_added: (data, site) => ({
    subject: "Your CBTS student account",
    text: `Dear ${data.name},\n\nThe Registrar has added your student record to the seminary's website. Your matricule is ${data.matricule}.\n\nThere you can see your timetable, results and school fees. If you do not have an account yet, choose "Create an account" and use this email address: ${data.email}\n${site}/apply/login\n\nIf you are not a student of the seminary, ignore this email.`,
  }),
  registration_approved: (data, site) => ({
    subject: "Your course registration is approved",
    text: `Dear ${data.name},\n\nYour course registration for ${data.semester} is approved. See your courses and timetable here:\n${site}/student/courses`,
  }),
  registration_returned: (data, site) => ({
    subject: "Your course registration needs a change",
    text: `Dear ${data.name},\n\nYour course registration for ${data.semester} was returned.\n\nMessage from the Registrar:\n${data.note}\n\nChange it and send it again here:\n${site}/student/registration`,
  }),
  letter_ready: (data, site) => ({
    subject: "Your admission letter is ready",
    text: `Dear ${data.name},\n\nYour admission letter for application ${data.number} is ready. Open and print it here:\n${site}/apply/letter`,
  }),
  results_published: (data, site) => ({
    subject: `Your result for ${data.course}`,
    text: `Dear ${data.name},\n\nYour result for ${data.course} is ready. See it here:\n${site}/student/results`,
  }),
  school_fee_charged: (data, site) => ({
    subject: `School fee: ${data.label}`,
    text: `Dear ${data.name},\n\nA school fee has been added to your account.\n\n${data.label}: ${formatAmount(data.amount)}${data.due_on ? `\nPay before: ${formatDay(data.due_on)}` : ""}\n\nSee it and pay here:\n${site}/student/fees`,
  }),
  school_payment_received: (data, site) => ({
    subject: "School fee payment received",
    text: `Dear ${data.name},\n\nWe have received ${formatAmount(data.amount)} for ${data.label}.\nInvoice: ${data.invoice}\nStill to pay: ${formatAmount(data.remaining)}\n\nYour fees:\n${site}/student/fees`,
  }),
  referee_request: (data, site) => ({
    subject: `Recommendation for ${data.applicant}, CBTS applicant`,
    // The secret part of the link sits after "#", which browsers never send to a web server or put in its logs.
    text: `Dear ${data.referee},\n\n${data.applicant} is applying to study at Cameroon Baptist Theological Seminary and named you as a referee.\n\nPlease write your confidential recommendation here within 14 days:\n${site}/referee#${data.token}\n\nThe applicant cannot read what you write. If you do not know this person, ignore this email.`,
  }),
};

const signature = "\n\nCameroon Baptist Theological Seminary\nKumba Campus";

export function renderEmail(template: string, data: EmailData, site: string): Email {
  const render = templates[template];
  if (!render) throw new Error(`Unknown email template: ${template}`);
  const { subject, text } = render(data, site);
  return { subject, text: text + signature };
}

export const templateNames = Object.keys(templates);
