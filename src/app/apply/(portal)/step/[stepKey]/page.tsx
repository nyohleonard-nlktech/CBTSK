import type { Metadata } from "next";
import { StepPage } from "@/features/applicant/step-page";
import { applicationSteps, findStep, type StepKey } from "@/features/applicant/steps";

type Props = { params: Promise<{ stepKey: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return applicationSteps.map(({ key }) => ({ stepKey: key }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findStep((await params).stepKey)?.label };
}

export default async function Page({ params }: Props) {
  // dynamicParams is off, so only the keys above can reach this page.
  return <StepPage stepKey={(await params).stepKey as StepKey} />;
}
