import type { Metadata } from "next";
import { SignInPage } from "@/features/session/sign-in-page";

export const metadata: Metadata = { title: "Sign in or create an account" };

export default function Page() {
  return <SignInPage />;
}
