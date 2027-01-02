/** The parts of the database that the browser uses, written by hand to match database/migrations. */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type StaffRole = "registrar" | "finance" | "admin" | "lecturer";
export type Role = StaffRole | "student" | "applicant";
export type ApplicationStatus =
  | "draft" | "submitted" | "under_review" | "awaiting_information" | "admitted" | "waitlisted" | "rejected" | "enrolled";
export type StepStatus = "not_started" | "in_progress" | "complete";
export type IntakeStatus = "draft" | "open" | "closed" | "archived";
export type ExamOutcome = "pending" | "pass" | "fail" | "absent" | "exempt";
export type QuoteStatus = "draft" | "approved" | "archived";
export type RequirementType = "document" | "referee";

export type CalendarRow = { id: string; name: string; start_month: number; end_month: number; description: string | null; open_to_applicants: boolean; created_at: string };
export type ApplicationRow = {
  id: string; applicant_user_id: string; cycle_id: string; campus_id: string | null; programme_id: string | null; calendar_id: string | null;
  application_number: string; status: ApplicationStatus; status_note: string | null; submitted_at: string | null; created_at: string;
};
export type ProfileRow = { user_id: string; email: string; display_name: string; first_name: string; last_name: string; phone: string | null };
export type StepRow = { application_id: string; step_key: string; status: StepStatus; data: Json; updated_at: string };
export type CampusRow = { id: string; code: string; name: string; active: boolean };
export type ProgrammeRow = { id: string; code: string; name: string; qualification_level: string; active: boolean };
export type IntakeRow = {
  id: string; code: string; label: string; starts_on: string | null; application_deadline: string | null; ends_on: string | null; status: IntakeStatus;
};
export type RequirementRow = {
  id: string; programme_id: string; cycle_id: string; requirement_type: RequirementType; code: string; label: string;
  required: boolean; configuration: { only_if_married?: boolean }; active: boolean;
};
export type FeeRow = { id: string; programme_id: string; cycle_id: string; fee_code: string; label: string; amount_minor: number; currency: string; active: boolean };
export type DocumentRow = {
  id: string; application_id: string; kind: string; original_filename: string; size_bytes: number; scan_status: string;
  review_status: "pending" | "accepted" | "rejected"; review_note: string | null; uploaded_at: string;
};
export type RefereeRow = {
  id: string; application_id: string; relationship: string; full_name: string; email: string; phone: string | null;
  invitation_status: "not_sent" | "sent" | "responded"; invited_at: string | null;
};
export type ExamSessionRow = { id: string; cycle_id: string; name: string; starts_at: string; ends_at: string; location: string | null; status: "scheduled" | "completed" | "cancelled" };
export type QuoteRow = {
  id: string; text: string; source: string; author: string | null; translation: string | null; category: string;
  rights_note: string; status: QuoteStatus; updated_at: string;
};
export type ApplicationSummary = {
  id: string; applicant_name: string; application_number: string; status: ApplicationStatus; programme: string | null; campus: string | null;
  cycle: string; fee_paid: boolean; submitted_at: string | null; created_at: string; total: number;
};

// --- Student management ---
export type YearStatus = "planned" | "active" | "closed";
export type StudentStatus = "active" | "deferred" | "withdrawn" | "completed" | "graduated";
export type ResultsStatus = "open" | "submitted" | "published";
export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export type Audience = "everyone" | "students" | "lecturers";

export type AcademicYearRow = { id: string; calendar_id: string; code: string; label: string; starts_on: string | null; ends_on: string | null; status: YearStatus };
export type TermRow = {
  id: string; academic_year_id: string; term: string; starts_on: string | null; ends_on: string | null; registration_opens_on: string | null; registration_closes_on: string | null;
  min_credits: number | null; max_credits: number; needs_approval: boolean;
};
export type RegistrationStatus = "submitted" | "approved" | "returned";
/** One row of my_registration_terms(). */
export type RegistrationTerm = {
  term_id: string; academic_year: string; term: string; starts_on: string | null; ends_on: string | null; registration_opens_on: string | null; registration_closes_on: string | null;
  min_credits: number | null; max_credits: number; needs_approval: boolean; is_open: boolean; status: RegistrationStatus | null; note: string | null; submitted_at: string | null;
};
/** One row of registration_classes(). */
export type RegistrationClass = {
  offering_id: string; course_code: string; course_title: string; credits: number | null; study_year: number; section: string; lecturers: string | null; lesson_times: string | null;
  selected: boolean; locked: boolean; passed_before: boolean;
};
/** One row of admin_list_registrations(). */
export type RegistrationRow = {
  id: string; student_id: string; display_name: string; matricule: string; programme: string; study_year: number; status: RegistrationStatus; note: string | null;
  submitted_at: string; credits: number; courses: string[];
};

// --- Letters, transcripts and the website ---
export type LetterContent = {
  name: string; address: string | null; programme: string; campus: string; calendar: string; intake: string; application_number: string; report_on: string; body: string;
  signatory_name: string; signatory_title: string;
};
export type TranscriptContent = {
  name: string; matricule: string; programme: string; campus: string; calendar: string | null; date_of_birth: string | null; enrolled_on: string | null; student_status: string;
  courses: CourseResult[]; scale: { letter: string; minimum: number; points: number; passed: boolean }[]; note: string; signatory_name: string; signatory_title: string;
};
export type IssuedDocumentRow = {
  id: string; number: string; verify_code: string; application_id: string | null; student_id: string | null; issued_at: string; revoked_at: string | null; revoked_reason: string | null;
} & ({ kind: "admission_letter"; content: LetterContent } | { kind: "transcript"; content: TranscriptContent });
export type PersonSection = "leadership" | "faculty";
export type SitePersonRow = {
  id: string; section: PersonSection; name: string; role: string; qualifications: string | null; bio: string | null; photo_id: string | null; position: number; published: boolean;
};
export type NewsRow = { id: string; slug: string; title: string; summary: string | null; body: string; photo_id: string | null; published: boolean; published_on: string };
export type CalendarEventRow = { id: string; title: string; starts_on: string; ends_on: string | null; calendar_id: string | null; note: string | null; published: boolean };
export type LibraryKind = "book" | "journal" | "thesis" | "online";
export type LibraryItemRow = { id: string; title: string; author: string | null; kind: LibraryKind; location: string | null; url: string | null; published: boolean };

export type CourseRow = { id: string; code: string; title: string; credits: number | null; description: string | null; active: boolean };
export type GradeBandRow = { id: string; letter: string; minimum: number; points: number; passed: boolean };
export type SchoolFeeRow = {
  id: string; academic_year_id: string; programme_id: string; study_year: number | null; label: string; amount_minor: number; due_on: string | null;
};
export type NoticeRow = {
  id: string; title: string; summary: string | null; body: string; status: "draft" | "published" | "archived"; audience: Audience; published_at: string | null; created_at: string;
};
export type AssessmentRow = { id: string; offering_id: string; name: string; weight: number; max_score: number };
export type ScoreRow = { id: string; assessment_id: string; student_id: string; score: number };
export type RegisterRow = { id: string; offering_id: string; held_at: string; topic: string | null; timetable_event_id: string | null };

/** One row of list_classes(). */
export type ClassSummary = {
  id: string; course_code: string; course_title: string; credits: number | null; academic_year_id: string; academic_year: string; term: string; section: string;
  study_year: number; programme_id: string; programme: string; campus_id: string; campus: string; lecturers: string | null; student_count: number; sessions_held: number;
  results_status: ResultsStatus; results_note: string | null;
};
/** One row of class_roster(). mark is out of 100 so far, or null before the first score. */
export type RosterRow = { student_id: string; display_name: string; matricule: string; attended: number; missed: number; mark: number | null };
/** One row of list_timetable(). */
export type Lesson = {
  id: string; offering_id: string; course_code: string; course_title: string; programme: string; campus: string; study_year: number; section: string;
  lecturers: string | null; starts_at: string; ends_at: string; venue: string | null; attendance_session_id: string | null;
};
export type StudentAttendance = {
  offering_id: string; course_code: string; course_title: string; academic_year: string; term: string; present: number; late: number; absent: number; excused: number;
};
/** One row of student_results(). letter, points and passed are null until staff add a grading scale. */
export type CourseResult = {
  offering_id: string; academic_year: string; term: string; course_code: string; course_title: string; credits: number | null; mark: number;
  letter: string | null; points: number | null; passed: boolean | null;
};
export type StudentProfile = {
  id: string; user_id: string; display_name: string; email: string; phone: string | null; matricule: string; programme_id: string; programme: string;
  campus_id: string; campus: string; study_year: number; status: StudentStatus; enrolled_on: string | null;
  /** Null for students who joined before online applications. */
  application_id: string | null;
  /** What the student still owes, in francs. Negative means credit. */
  balance: number;
};
export type StudentSummary = {
  id: string; display_name: string; matricule: string; programme: string; campus: string; study_year: number; status: StudentStatus; balance: number; total: number;
};

type ForeignKey<Name extends string, Column extends string, Target extends string, TargetColumn extends string = "id", OneToOne extends boolean = false> = {
  foreignKeyName: Name; columns: [Column]; isOneToOne: OneToOne; referencedRelation: Target; referencedColumns: [TargetColumn];
};
type Table<Row, Keys extends ForeignKey<string, string, string, string, boolean>[] = []> = {
  Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: Keys;
};
type Procedure<Args, Returns = undefined> = { Args: Args; Returns: Returns };
type NoArguments = Record<PropertyKey, never>;

export type Database = {
  public: {
    Tables: {
      user_profiles: Table<ProfileRow>;
      user_role_assignments: Table<{ user_id: string; role_code: string }>;
      campuses: Table<CampusRow>;
      programmes: Table<ProgrammeRow>;
      admission_cycles: Table<IntakeRow>;
      programme_requirements: Table<RequirementRow, [ForeignKey<"programme_requirements_programme_id_fkey", "programme_id", "programmes">]>;
      fee_schedules: Table<FeeRow, [ForeignKey<"fee_schedules_programme_id_fkey", "programme_id", "programmes">]>;
      ministry_areas: Table<{ id: string; name: string; active: boolean }>;
      portal_settings: Table<{ key: string; value: string }>;
      applications: Table<ApplicationRow, [
        ForeignKey<"applications_applicant_user_id_fkey", "applicant_user_id", "user_profiles", "user_id">,
        ForeignKey<"applications_campus_id_fkey", "campus_id", "campuses">,
        ForeignKey<"applications_programme_id_fkey", "programme_id", "programmes">,
        ForeignKey<"applications_cycle_id_fkey", "cycle_id", "admission_cycles">,
        ForeignKey<"applications_calendar_id_fkey", "calendar_id", "study_calendars">,
      ]>;
      application_step_progress: Table<StepRow>;
      application_documents: Table<DocumentRow>;
      referees: Table<RefereeRow>;
      referee_responses: Table<{ referee_id: string; recommendation: string; submitted_at: string }>;
      entrance_exam_sessions: Table<ExamSessionRow>;
      entrance_exam_results: Table<{ id: string; application_id: string; exam_session_id: string | null; score: number | null; outcome: ExamOutcome }, [
        ForeignKey<"entrance_exam_results_exam_session_id_fkey", "exam_session_id", "entrance_exam_sessions">,
      ]>;
      invoices: Table<{
        id: string; application_id: string | null; student_user_id: string | null; school_fee_id: string | null; invoice_number: string; label: string | null; due_on: string | null;
        amount_due_minor: number; currency: string; status: "open" | "partially_paid" | "paid" | "void"; created_at: string;
      }>;
      payments: Table<{ id: string; invoice_id: string; provider: string; provider_reference: string | null; amount_minor: number; currency: string; status: string; created_at: string; updated_at: string }, [
        ForeignKey<"payments_invoice_id_fkey", "invoice_id", "invoices">,
      ]>;
      students: Table<{
        id: string; user_id: string; source_application_id: string | null; matricule: string; status: string; enrolled_on: string | null;
        programme_id: string; campus_id: string; study_year: number; calendar_id: string;
      }, [ForeignKey<"students_user_id_fkey", "user_id", "user_profiles", "user_id", true>]>;
      study_calendars: Table<CalendarRow>;
      academic_years: Table<AcademicYearRow>;
      academic_terms: Table<TermRow>;
      issued_documents: Table<IssuedDocumentRow>;
      site_people: Table<SitePersonRow>;
      news_posts: Table<NewsRow>;
      calendar_events: Table<CalendarEventRow>;
      library_items: Table<LibraryItemRow>;
      courses: Table<CourseRow>;
      grade_bands: Table<GradeBandRow>;
      school_fees: Table<SchoolFeeRow>;
      announcements: Table<NoticeRow>;
      assessment_components: Table<AssessmentRow>;
      grades: Table<ScoreRow>;
      lecturer_assignments: Table<{ offering_id: string; lecturer_user_id: string }>;
      attendance_sessions: Table<RegisterRow>;
      attendance_records: Table<{ session_id: string; student_id: string; status: AttendanceStatus }>;
      student_status_history: Table<{ id: string; student_id: string; old_status: string | null; new_status: string; reason: string | null; changed_at: string }>;
      email_outbox: Table<{ id: string; recipient: string; template_key: string; status: "queued" | "sending" | "sent" | "failed"; attempts: number; last_error: string | null; created_at: string }>;
      quotes: Table<QuoteRow>;
      quote_favorites: Table<{ user_id: string; quote_id: string }, [ForeignKey<"quote_favorites_quote_id_fkey", "quote_id", "quotes">]>;
    };
    Views: Record<string, never>;
    Functions: {
      start_application: Procedure<{ p_new?: boolean }, string | null>;
      application_blockers: Procedure<{ p_application_id: string }, { step_key: string | null; message: string }[]>;
      complete_application_step: Procedure<{ p_application_id: string; p_step_key: string; p_data: Json }>;
      submit_application: Procedure<{ p_application_id: string }>;
      resend_referee_requests: Procedure<{ p_application_id: string }, number>;

      admin_list_applications: Procedure<{ p_search?: string; p_status?: ApplicationStatus | null; p_limit?: number; p_offset?: number }, ApplicationSummary[]>;
      admin_application_counts: Procedure<NoArguments, { status: ApplicationStatus; total: number }[]>;
      admin_set_application_status: Procedure<{ p_application_id: string; p_status: ApplicationStatus; p_note: string | null }>;
      admin_review_document: Procedure<{ p_document_id: string; p_review_status: "accepted" | "rejected"; p_note: string | null }>;
      admin_record_bursary_payment: Procedure<{ p_application_id: string; p_receipt_number: string }>;
      admin_save_exam_result: Procedure<{ p_application_id: string; p_session_id: string | null; p_outcome: ExamOutcome; p_score: number | null }>;
      admin_suggest_matricule: Procedure<{ p_application_id: string }, string>;
      admin_enrol_student: Procedure<{ p_application_id: string; p_matricule: string }>;
      admin_correct_matricule: Procedure<{ p_application_id: string; p_matricule: string; p_reason: string }>;
      admin_copy_intake_setup: Procedure<{ p_cycle_id: string }>;
      admin_retry_emails: Procedure<NoArguments, number>;
      list_classes: Procedure<{ p_academic_year_id?: string; p_view?: "teaching" | "attending" }, ClassSummary[]>;
      admin_create_class: Procedure<{ p_course_id: string; p_academic_year_id: string; p_programme_id: string; p_campus_id: string; p_term: string; p_study_year: number; p_section?: string }, string>;
      admin_delete_class: Procedure<{ p_offering_id: string }>;
      admin_list_lecturers: Procedure<NoArguments, { user_id: string; display_name: string; email: string }[]>;
      admin_set_class_lecturers: Procedure<{ p_offering_id: string; p_user_ids: string[] }>;
      admin_fill_class: Procedure<{ p_offering_id: string }, number>;
      admin_set_class_student: Procedure<{ p_offering_id: string; p_matricule: string; p_enrolled: boolean }>;
      class_roster: Procedure<{ p_offering_id: string }, RosterRow[]>;
      list_timetable: Procedure<{ p_from: string; p_to: string; p_offering_id?: string; p_view?: "teaching" | "attending" }, Lesson[]>;
      admin_add_lessons: Procedure<{ p_offering_id: string; p_starts_at: string; p_ends_at: string; p_venue: string; p_until: string | null }, number>;
      admin_delete_lesson: Procedure<{ p_lesson_id: string; p_following?: boolean }, number>;
      save_attendance: Procedure<{
        p_offering_id: string; p_session_id: string | null; p_lesson_id: string | null; p_held_at: string | null; p_topic: string; p_records: Record<string, AttendanceStatus>;
      }, string>;
      student_attendance: Procedure<{ p_student_id: string }, StudentAttendance[]>;
      save_assessment: Procedure<{ p_offering_id: string; p_assessment_id: string | null; p_name: string; p_weight: number; p_max_score: number }, string>;
      delete_assessment: Procedure<{ p_assessment_id: string }>;
      save_scores: Procedure<{ p_assessment_id: string; p_scores: Record<string, number | null> }>;
      submit_results: Procedure<{ p_offering_id: string }>;
      admin_publish_results: Procedure<{ p_offering_id: string }>;
      admin_return_results: Procedure<{ p_offering_id: string; p_note: string }>;
      student_results: Procedure<{ p_student_id: string }, CourseResult[]>;
      student_profile: Procedure<{ p_student_id?: string }, StudentProfile[]>;
      admin_list_students: Procedure<{ p_search?: string; p_programme_id?: string; p_status?: StudentStatus; p_owing?: boolean; p_limit?: number; p_offset?: number }, StudentSummary[]>;
      admin_update_student: Procedure<{ p_student_id: string; p_study_year: number; p_status: StudentStatus; p_reason: string | null }>;
      admin_add_student: Procedure<{
        p_first_name: string; p_last_name: string; p_email: string; p_phone: string; p_matricule: string;
        p_programme_id: string; p_campus_id: string; p_study_year: number; p_enrolled_on: string; p_calendar_id?: string | null;
      }, string>;
      admin_set_student_calendar: Procedure<{ p_student_id: string; p_calendar_id: string }>;
      my_registration_terms: Procedure<NoArguments, RegistrationTerm[]>;
      registration_classes: Procedure<{ p_term_id: string }, RegistrationClass[]>;
      submit_registration: Procedure<{ p_term_id: string; p_offering_ids: string[] }, "submitted" | "approved">;
      admin_list_registrations: Procedure<{ p_term_id: string }, RegistrationRow[]>;
      admin_decide_registration: Procedure<{ p_registration_id: string; p_approve: boolean; p_note: string | null }>;
      admin_approve_registrations: Procedure<{ p_term_id: string }, number>;
      admin_issue_letter: Procedure<{ p_application_id: string; p_report_on: string }, string>;
      admin_issue_transcript: Procedure<{ p_student_id: string }, string>;
      admin_revoke_document: Procedure<{ p_document_id: string; p_reason: string }>;
      claim_student_record: Procedure<NoArguments, boolean>;
      admin_change_student_email: Procedure<{ p_student_id: string; p_email: string }>;
      admin_correct_student_matricule: Procedure<{ p_student_id: string; p_matricule: string; p_reason: string }>;
      admin_move_students_up: Procedure<{ p_student_ids: string[]; p_from_year: number }, number>;
      admin_charge_school_fee: Procedure<{ p_school_fee_id: string }, number>;
      admin_void_charge: Procedure<{ p_invoice_id: string; p_reason: string }>;
      admin_record_school_payment: Procedure<{ p_invoice_id: string; p_amount: number; p_method: "bursary" | "scholarship"; p_reference: string }>;
      admin_cancel_school_payment: Procedure<{ p_payment_id: string; p_reason: string }>;
      admin_list_staff: Procedure<NoArguments, { email: string; display_name: string; role_code: StaffRole }[]>;
      admin_set_staff_role: Procedure<{ p_email: string; p_role: StaffRole; p_enabled: boolean }>;
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
