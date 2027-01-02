"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useApplication } from "../application-context";
import { FormSelect, FormText, FormTextArea } from "../form-fields";
import { experienceSchema, financeSchema, maritalSchema, personalSchema } from "../schemas";
import { StepForm } from "../step-form";

const asOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

export function PersonalStep() {
  const { profile } = useApplication();
  return (
    <StepForm stepKey="personal_information" schema={personalSchema} defaults={{
      first_name: profile.first_name, last_name: profile.last_name, phone: profile.phone ?? "", date_of_birth: "", gender: "",
      nationality: "Cameroonian", id_card_number: "", address: "", emergency_contact: "",
    }}>
      <div className="grid gap-6 sm:grid-cols-2">
        <FormText name="first_name" label="First name" autoComplete="given-name" />
        <FormText name="last_name" label="Last name" autoComplete="family-name" />
        <FormText name="date_of_birth" label="Date of birth" type="date" autoComplete="bday" />
        <FormSelect name="gender" label="Gender" placeholder="Choose one" options={asOptions(["Female", "Male"])} />
        <FormText name="nationality" label="Nationality" />
        <FormText name="id_card_number" label="ID card number" autoComplete="off" />
      </div>
      <FormText name="address" label="Address" hint="Quarter, town and region." autoComplete="street-address" />
      <FormText name="phone" label="Phone number" type="tel" autoComplete="tel" />
      <FormText name="emergency_contact" label="Emergency contact" hint="The name and phone number of someone we can call." autoComplete="off" />
    </StepForm>
  );
}

export function MaritalStep() {
  return (
    <StepForm stepKey="marital_status" schema={maritalSchema} defaults={{ status: "", spouse_name: "" }}>
      <FormSelect name="status" label="Marital status" placeholder="Choose one" options={asOptions(["Single", "Married", "Widowed", "Divorced"])} />
      <OnlyWhen name="status" values={["Married"]}>
        <FormText name="spouse_name" label="Spouse’s name" hint="You will also need to upload your marriage certificate." />
      </OnlyWhen>
    </StepForm>
  );
}

export function FinanceStep() {
  return (
    <StepForm stepKey="finance" schema={financeSchema} defaults={{ source: "", sponsor_name: "", sponsor_contact: "" }}>
      <FormSelect name="source" label="Who will pay for your studies?" placeholder="Choose one" options={asOptions(["Self", "Family", "Church", "Sponsor", "Other"])} />
      <OnlyWhen name="source" values={["Family", "Church", "Sponsor", "Other"]}>
        <FormText name="sponsor_name" label="Name of the person, church or organisation" optional />
        <FormText name="sponsor_contact" label="Their phone number or email" optional />
      </OnlyWhen>
    </StepForm>
  );
}

export function ExperienceStep() {
  return (
    <StepForm stepKey="christian_experience" schema={experienceSchema} defaults={{ testimony: "", call_to_ministry: "", church: "", pastor: "", years: "", baptism: "" }}>
      <FormTextArea name="testimony" label="Your testimony of salvation" rows={8} />
      <FormTextArea name="call_to_ministry" label="Your call to ministry" rows={8} />
      <div className="grid gap-6 sm:grid-cols-2">
        <FormText name="church" label="Church" hint="Where you are a member now." />
        <FormText name="pastor" label="Your pastor’s name" hint="First and last name." />
        <FormText name="years" label="Years as a member" inputMode="numeric" />
        <FormText name="baptism" label="Baptism" placeholder="Kumba, 2012" hint="Place and year." />
      </div>
    </StepForm>
  );
}

/** Shows its fields only while another answer has one of the given values. */
function OnlyWhen({ name, values, children }: { name: string; values: string[]; children: React.ReactNode }) {
  const { control } = useFormContext();
  return values.includes(useWatch({ control, name })) ? <>{children}</> : null;
}
