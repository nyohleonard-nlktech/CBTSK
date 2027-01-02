"use client";

import type { ComponentProps } from "react";
import { useFormContext } from "react-hook-form";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { errorFor } from "./step-form";

/* The shared fields, connected to the surrounding <StepForm> by name. */

type Named<T> = Omit<T, "error" | "name"> & { name: string };

export function FormText(props: Named<ComponentProps<typeof TextField>>) {
  const { register, formState: { errors } } = useFormContext();
  return <TextField {...props} {...register(props.name)} error={errorFor(errors, props.name)} />;
}

export function FormTextArea(props: Named<ComponentProps<typeof TextAreaField>>) {
  const { register, formState: { errors } } = useFormContext();
  return <TextAreaField {...props} {...register(props.name)} error={errorFor(errors, props.name)} />;
}

export function FormSelect(props: Named<ComponentProps<typeof SelectField>>) {
  const { register, formState: { errors } } = useFormContext();
  return <SelectField {...props} {...register(props.name)} error={errorFor(errors, props.name)} />;
}
