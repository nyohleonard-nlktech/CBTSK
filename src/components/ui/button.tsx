import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";

export type ButtonTone = "primary" | "secondary" | "danger" | "gold";

const tones: Record<ButtonTone, string> = {
  primary: "border-crest bg-crest text-white hover:bg-crest-deep",
  secondary: "border-line-strong bg-white text-ink hover:border-crest hover:bg-crest-tint",
  danger: "border-danger bg-white text-danger hover:bg-danger-tint",
  gold: "border-gold bg-gold text-crest-deep hover:border-white hover:bg-white",
};

export function buttonClass(tone: ButtonTone = "primary", className = ""): string {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-control border px-5 py-2.5 text-center font-semibold leading-tight transition-colors duration-150 disabled:opacity-60 ${tones[tone]} ${className}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  /** While set, the button is disabled and shows this text instead of its label. */
  busyLabel?: string | false;
};

export function Button({ tone, busyLabel, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || Boolean(busyLabel)} className={buttonClass(tone, className)} {...rest}>
      {busyLabel || children}
    </button>
  );
}

export function ButtonLink({ tone, className, ...rest }: ComponentProps<typeof Link> & { tone?: ButtonTone }) {
  return <Link className={buttonClass(tone, className)} {...rest} />;
}
