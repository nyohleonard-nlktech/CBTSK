"use client";

import type { ComponentType } from "react";
import { Notice } from "@/components/ui/notice";
import { useApplication } from "./application-context";
import { applicationSteps, findStep, type StepKey } from "./steps";
import { CourseStep } from "./steps/course-step";
import { CredentialsStep, MedicalStep } from "./steps/document-steps";
import { EducationStep } from "./steps/education-step";
import { ExamStep, MinistryStep, PledgeStep } from "./steps/other-steps";
import { PaymentStep } from "./steps/payment-step";
import { RefereesStep } from "./steps/referees-step";
import { ExperienceStep, FinanceStep, MaritalStep, PersonalStep } from "./steps/simple-steps";

const stepContent: Record<StepKey, ComponentType> = {
  pick_course: CourseStep,
  education: EducationStep,
  personal_information: PersonalStep,
  marital_status: MaritalStep,
  finance: FinanceStep,
  christian_experience: ExperienceStep,
  ministerial_interest: MinistryStep,
  pledge: PledgeStep,
  referees: RefereesStep,
  credential_uploads: CredentialsStep,
  medical_clearance: MedicalStep,
  payment: PaymentStep,
  entrance_exam: ExamStep,
};

export function StepPage({ stepKey }: { stepKey: StepKey }) {
  const { editable } = useApplication();
  const step = findStep(stepKey);
  const number = applicationSteps.findIndex(({ key }) => key === stepKey) + 1;
  const Content = stepContent[stepKey];
  return (
    <div className="max-w-3xl">
      <p className="text-muted">Section {number} of {applicationSteps.length}</p>
      <h1 className="mt-1 text-4xl">{step?.label}</h1>
      <p className="mb-8 mt-2 text-lg text-muted">{step?.summary}</p>
      {!editable && stepKey !== "entrance_exam" && (
        <div className="mb-6"><Notice><p>You have submitted your application, so these answers are locked. Contact the admissions office if something is wrong.</p></Notice></div>
      )}
      <Content />
    </div>
  );
}
