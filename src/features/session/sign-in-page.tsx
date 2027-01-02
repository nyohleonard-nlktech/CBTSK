"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { confirmEmailSchema, forgotPasswordSchema, resetPasswordSchema, signInSchema, signUpSchema } from "@/features/applicant/schemas";
import { auth, authMessage, type User } from "@/lib/data/auth";
import { dataClient } from "@/lib/data/client";
import { AccountFrame } from "./account-frame";
import { homeFor } from "./home";
import { PasswordField } from "./password-field";

type Mode = "sign-in" | "sign-up" | "confirm-email" | "forgot" | "reset";
type FormProps = {
  email: string;
  /** A short message carried over from the form before, such as "Your password is changed." */
  message: string;
  goTo: (mode: Mode, email: string, message?: string) => void;
  onSignedIn: (user: User) => Promise<void>;
};

const forms: Record<Mode, { title: string; Form: (props: FormProps) => React.ReactNode }> = {
  "sign-in": { title: "Sign in", Form: SignInForm },
  "sign-up": { title: "Create an account", Form: SignUpForm },
  "confirm-email": { title: "Check your email", Form: ConfirmEmailForm },
  forgot: { title: "Reset your password", Form: ForgotPasswordForm },
  reset: { title: "Choose a new password", Form: ResetPasswordForm },
};

export function SignInPage() {
  const router = useRouter();
  // The address carries over between forms, so nobody types it twice.
  const [current, setCurrent] = useState<{ mode: Mode; email: string; message: string }>({ mode: "sign-in", email: "", message: "" });
  const { title, Form } = forms[current.mode];

  async function onSignedIn(user: User) {
    // Someone the office added as an existing student gets that record on their first visit.
    await dataClient().rpc("claim_student_record");
    const { data } = await dataClient().from("user_role_assignments").select("role_code").eq("user_id", user.id);
    router.replace(homeFor(data?.map(({ role_code }) => role_code) ?? []));
  }

  return (
    <AccountFrame title="Welcome to CBTS" text="One account for your application, your studies and your work with us.">
      <h2 className="mb-6 text-3xl">{title}</h2>
      <Form email={current.email} message={current.message} onSignedIn={onSignedIn} goTo={(mode, email, message = "") => setCurrent({ mode, email, message })} />
    </AccountFrame>
  );
}

const linkButton = "text-link inline-flex min-h-11 items-center";

function Problem({ text }: { text: string }) {
  return text && <Notice tone="error"><p>{text}</p></Notice>;
}

function SignInForm({ email, message, goTo, onSignedIn }: FormProps) {
  const [problem, setProblem] = useState("");
  const form = useForm<z.infer<typeof signInSchema>>({ resolver: zodResolver(signInSchema), defaultValues: { email, password: "" } });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: z.infer<typeof signInSchema>) {
    setProblem("");
    const { data, error } = await auth.signIn(values);
    if (!error) return onSignedIn(data.user);
    if (error.code !== "EMAIL_NOT_VERIFIED") return setProblem(authMessage(error));
    await auth.sendConfirmationCode(values.email);
    goTo("confirm-email", values.email);
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-5">
      {message && !problem && <Notice tone="success"><p>{message}</p></Notice>}
      <Problem text={problem} />
      <TextField label="Email address" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <PasswordField label="Password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
      <Button type="submit" className="w-full" busyLabel={isSubmitting && "Signing in…"}>Sign in</Button>
      <div className="flex flex-wrap justify-between gap-x-6 border-t border-line pt-3">
        <button type="button" className={linkButton} onClick={() => goTo("sign-up", form.getValues("email"))}>Create an account</button>
        <button type="button" className={linkButton} onClick={() => goTo("forgot", form.getValues("email"))}>Forgot your password?</button>
      </div>
    </form>
  );
}

function SignUpForm({ email, goTo }: FormProps) {
  const [problem, setProblem] = useState("");
  const form = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { first_name: "", last_name: "", email, password: "", consent: false as unknown as true },
  });
  const { errors, isSubmitting } = form.formState;

  async function submit({ email: address, password, first_name, last_name }: z.infer<typeof signUpSchema>) {
    setProblem("");
    const { error } = await auth.signUp({ name: `${first_name} ${last_name}`, email: address, password });
    if (error) setProblem(authMessage(error));
    else goTo("confirm-email", address);
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-5">
      <Problem text={problem} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="First name" autoComplete="given-name" error={errors.first_name?.message} {...form.register("first_name")} />
        <TextField label="Last name" autoComplete="family-name" error={errors.last_name?.message} {...form.register("last_name")} />
      </div>
      <TextField label="Email address" type="email" autoComplete="email" hint="We will send a code to this address." error={errors.email?.message} {...form.register("email")} />
      <PasswordField label="Password" autoComplete="new-password" hint="At least 10 characters. A short sentence works well." error={errors.password?.message} {...form.register("password")} />
      <CheckboxField
        label={<>I have read the <Link className="text-link" href="/privacy" target="_blank">privacy notice</Link> and agree that CBTS may use my information to process this application.</>}
        error={errors.consent?.message}
        {...form.register("consent")}
      />
      <Button type="submit" className="w-full" busyLabel={isSubmitting && "Creating your account…"}>Create account</Button>
      <p className="border-t border-line pt-3">Already have an account? <button type="button" className={linkButton} onClick={() => goTo("sign-in", form.getValues("email"))}>Sign in</button></p>
    </form>
  );
}

const codeField = { label: "6-digit code", inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6 } as const;

function ConfirmEmailForm({ email, goTo, onSignedIn }: FormProps) {
  const [problem, setProblem] = useState("");
  const form = useForm<z.infer<typeof confirmEmailSchema>>({ resolver: zodResolver(confirmEmailSchema), defaultValues: { code: "" } });
  const { errors, isSubmitting } = form.formState;

  async function submit({ code }: z.infer<typeof confirmEmailSchema>) {
    setProblem("");
    const { error } = await auth.confirmEmail(email, code);
    if (error) return setProblem(authMessage(error));
    // Confirming the address usually signs the person in as well.
    const { data } = await auth.session();
    if (data?.user) return onSignedIn(data.user);
    goTo("sign-in", email, "Your email address is confirmed. Sign in to start.");
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-5">
      <p className="text-lg">We sent a code to <strong className="break-all">{email}</strong>. Look in your spam folder if it is not there.</p>
      <Problem text={problem} />
      <TextField {...codeField} error={errors.code?.message} {...form.register("code")} />
      <Button type="submit" className="w-full" busyLabel={isSubmitting && "Checking…"}>Confirm email</Button>
      <SendCodeAgain send={() => auth.sendConfirmationCode(email)} />
      <button type="button" className={linkButton} onClick={() => goTo("sign-in", email)}>Back to sign in</button>
    </form>
  );
}

function ForgotPasswordForm({ email, goTo }: FormProps) {
  const [problem, setProblem] = useState("");
  const form = useForm<z.infer<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email } });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: z.infer<typeof forgotPasswordSchema>) {
    const { error } = await auth.sendResetCode(values.email);
    if (error) setProblem(authMessage(error));
    else goTo("reset", values.email);
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-5">
      <Problem text={problem} />
      <TextField label="Email address" type="email" autoComplete="email" hint="We will email you a code to choose a new password." error={errors.email?.message} {...form.register("email")} />
      <Button type="submit" className="w-full" busyLabel={isSubmitting && "Sending…"}>Send code</Button>
      <button type="button" className={linkButton} onClick={() => goTo("sign-in", form.getValues("email"))}>Back to sign in</button>
    </form>
  );
}

function ResetPasswordForm({ email, goTo }: FormProps) {
  const [problem, setProblem] = useState("");
  const form = useForm<z.infer<typeof resetPasswordSchema>>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { code: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  async function submit({ code, password }: z.infer<typeof resetPasswordSchema>) {
    setProblem("");
    const { error } = await auth.resetPassword(email, code, password);
    if (error) setProblem(authMessage(error));
    else goTo("sign-in", email, "Your password is changed. Sign in with the new one.");
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-5">
      {/* The wording never reveals whether an account exists. */}
      <p className="text-lg">If <strong className="break-all">{email}</strong> has an account, a code is on its way. Look in your spam folder too.</p>
      <Problem text={problem} />
      <TextField {...codeField} error={errors.code?.message} {...form.register("code")} />
      <PasswordField label="New password" autoComplete="new-password" hint="At least 10 characters." error={errors.password?.message} {...form.register("password")} />
      <Button type="submit" className="w-full" busyLabel={isSubmitting && "Saving…"}>Save new password</Button>
      <SendCodeAgain send={() => auth.sendResetCode(email)} />
      <button type="button" className={linkButton} onClick={() => goTo("sign-in", email)}>Back to sign in</button>
    </form>
  );
}

const resendWaitSeconds = 60;

function SendCodeAgain({ send }: { send: () => ReturnType<typeof auth.sendResetCode> }) {
  const [wait, setWait] = useState(resendWaitSeconds);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (wait === 0) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setWait(resendWaitSeconds);
    const { error } = await send();
    setMessage(error ? authMessage(error) : "Sent. It can take a few minutes to arrive.");
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button tone="secondary" disabled={wait > 0} onClick={resend}>{wait > 0 ? `Send again in ${wait}s` : "Send again"}</Button>
      <p role="status">{message}</p>
    </div>
  );
}
