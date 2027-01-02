import type { ApplicationStatus } from "@/lib/data/types";

export type StatusChange = {
  to: ApplicationStatus;
  /** Button text: says what will happen. */
  action: string;
  /** Whether staff must explain the change to the applicant. */
  noteRequired: boolean;
  tone: "primary" | "secondary" | "danger";
};

/**
 * The moves a registrar can make from each status.
 * The database enforces the same list in app_private.allowed_status_changes(); a test keeps them equal.
 */
export const statusChanges: Record<ApplicationStatus, StatusChange[]> = {
  draft: [],
  submitted: [
    { to: "under_review", action: "Start review", noteRequired: false, tone: "primary" },
    { to: "awaiting_information", action: "Return to applicant", noteRequired: true, tone: "secondary" },
  ],
  awaiting_information: [],
  under_review: [
    { to: "admitted", action: "Admit", noteRequired: false, tone: "primary" },
    { to: "waitlisted", action: "Add to waiting list", noteRequired: false, tone: "secondary" },
    { to: "rejected", action: "Decline", noteRequired: true, tone: "danger" },
    { to: "awaiting_information", action: "Return to applicant", noteRequired: true, tone: "secondary" },
  ],
  waitlisted: [
    { to: "admitted", action: "Admit", noteRequired: false, tone: "primary" },
    { to: "rejected", action: "Decline", noteRequired: true, tone: "danger" },
    { to: "under_review", action: "Reopen review", noteRequired: false, tone: "secondary" },
  ],
  admitted: [{ to: "under_review", action: "Reopen review", noteRequired: true, tone: "secondary" }],
  rejected: [{ to: "under_review", action: "Reopen review", noteRequired: true, tone: "secondary" }],
  enrolled: [],
};
