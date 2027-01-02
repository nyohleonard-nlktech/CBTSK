import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "./types";

export type DataClient = PostgrestClient<Database>;

let client: DataClient | null = null;

/**
 * Queries the database through our own server (src/app/api/data), which adds the signed-in person's
 * token. The database then decides which rows that person may see. Browser only.
 */
export function dataClient(): DataClient {
  return client ??= new PostgrestClient<Database>(`${window.location.origin}/api/data`);
}

type DatabaseError = { code?: string; message: string; error?: string };

/** Our data route answers { error } instead of a database error when nobody is signed in. */
export const isSignedOut = (error: DatabaseError) => error.error === "Sign in to continue.";

/** The database writes messages with these codes for people, for example "Add this referee: Pastor". */
export function databaseMessage(error: DatabaseError, fallback: string): string {
  if (isSignedOut(error)) return "Your sign-in has ended. Sign in again in a new tab, then come back and save.";
  if (error.code === "22023") return `${error.message.replace(/\.$/, "")}.`;
  if (error.code === "23505") return "This already exists.";
  return fallback;
}

/** status is 0 when the server could not be reached. */
export type ApiResult<T> = { data: T; error: null } | { data: null; error: string; status: number };

/** Calls one of our own server routes. Returns its data, or a message to show. */
export async function callApi<T>(path: string, options: { method?: "GET" | "POST" | "DELETE"; body?: FormData | object } = {}): Promise<ApiResult<T>> {
  const { method = "POST", body } = options;
  const isForm = body instanceof FormData;
  try {
    const response = await fetch(path, {
      method,
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : body && JSON.stringify(body),
    });
    const answer = await response.json();
    if (response.ok) return { data: answer as T, error: null };
    if (typeof answer?.error === "string") return { data: null, error: answer.error, status: response.status };
  } catch {
    // No connection, or an answer that is not JSON. Both get the message below.
  }
  return { data: null, error: "We could not reach the server. Check your connection and try again.", status: 0 };
}
