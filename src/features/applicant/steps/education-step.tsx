"use client";

import { FormText } from "../form-fields";
import { educationSchema } from "../schemas";
import { StepForm } from "../step-form";
import { EntryList } from "./entry-list";

const emptyEntry = { institution: "", qualification: "", year: "", grade: "" };

export function EducationStep() {
  return (
    <StepForm stepKey="education" schema={educationSchema} defaults={{ entries: [emptyEntry] }}>
      <EntryList name="entries" noun="Qualification" emptyEntry={emptyEntry}>
        {(path) => (
          <>
            <FormText name={`${path}.institution`} label="School or institution" />
            <FormText name={`${path}.qualification`} label="Qualification" placeholder="GCE O Level" />
            <FormText name={`${path}.year`} label="Year completed" inputMode="numeric" />
            <FormText name={`${path}.grade`} label="Grade or result" />
          </>
        )}
      </EntryList>
    </StepForm>
  );
}
