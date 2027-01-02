/** Signing in and out, through our own server (src/app/api/auth), so the session cookie belongs to this site. */

export type User = { id: string; name: string; email: string; emailVerified: boolean };
export type AuthError = { code: string };
type AuthResult<T> = { data: T; error: null } | { data: null; error: AuthError };

async function request<T>(path: string, body?: object): Promise<AuthResult<T>> {
  try {
    const response = await fetch(`/api/auth/${path}`, body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : { cache: "no-store" });
    const answer = await response.json().catch(() => null);
    return response.ok ? { data: answer as T, error: null } : { data: null, error: { code: answer?.code ?? "UNKNOWN" } };
  } catch {
    return { data: null, error: { code: "NO_CONNECTION" } };
  }
}

export const auth = {
  /** The signed-in person, or null data when nobody is signed in. */
  session: () => request<{ user: User } | null>("get-session"),
  signIn: (values: { email: string; password: string }) => request<{ user: User }>("sign-in/email", values),
  /** Sends a 6-digit code to confirm the address. */
  signUp: (values: { name: string; email: string; password: string }) => request<{ user: User }>("sign-up/email", values),
  signOut: () => request("sign-out", {}),
  sendConfirmationCode: (email: string) => request("email-otp/send-verification-otp", { email, type: "email-verification" }),
  confirmEmail: (email: string, otp: string) => request("email-otp/verify-email", { email, otp }),
  sendResetCode: (email: string) => request("email-otp/send-verification-otp", { email, type: "forget-password" }),
  resetPassword: (email: string, otp: string, password: string) => request("email-otp/reset-password", { email, otp, password }),
};

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match. Check both, or reset your password.",
  USER_ALREADY_EXISTS: "That address already has an account. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "That address already has an account. Sign in instead.",
  INVALID_OTP: "That code is not right. Check the latest email from us.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Ask for a new one.",
  PASSWORD_TOO_SHORT: "Use a longer password.",
  PORTAL_NOT_READY: "Online applications are not open yet.",
};

export function authMessage(error: AuthError): string {
  return messages[error.code] ?? "Something went wrong. Check your connection and try again in a minute.";
}
