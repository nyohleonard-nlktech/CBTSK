import "server-only";
import { createHash } from "node:crypto";
import { createNeonAuth } from "@neon/auth/next/server";
import { env, portalIsReady } from "./env";
import { ApiError } from "./http";

type AuthHandlers = ReturnType<ReturnType<typeof createNeonAuth>["handler"]>;
let handlers: AuthHandlers | null = null;

/** Passes sign-in requests to Neon Auth and stores its session cookie under our own address. */
export function authHandlers(): AuthHandlers {
  return handlers ??= createNeonAuth({ baseUrl: env.authUrl()!, cookies: { secret: env.cookieSecret()! } }).handler();
}

type AccessToken = { token: string; userId: string; expiresAt: number };
/** Remembers tokens for a few minutes, so a page with ten queries does not sign in ten times. */
const tokenCache = new Map<string, AccessToken>();
const longestUse = 5 * 60_000;

/** The signed-in person and their short-lived database token. Fails when nobody is signed in. */
export async function requireUser(request: Request): Promise<AccessToken> {
  if (!portalIsReady()) throw new ApiError(503, "Online applications are not open yet.");
  const cookie = request.headers.get("cookie") ?? "";
  const cacheKey = createHash("sha256").update(cookie).digest("base64");
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const answer = await authHandlers().GET(
    new Request(new URL("/api/auth/token", request.url), { headers: { cookie } }),
    { params: Promise.resolve({ path: ["token"] }) },
  );
  const token: unknown = answer.ok ? (await answer.json().catch(() => null))?.token : null;
  if (typeof token !== "string") throw new ApiError(401, "Sign in to continue.");

  // The token came straight from Neon Auth, so it only needs to be read here. The database verifies its signature.
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub: string; exp: number };
  const access = { token, userId: claims.sub, expiresAt: Math.min(claims.exp * 1000 - 60_000, Date.now() + longestUse) };
  if (tokenCache.size > 1000) tokenCache.clear();
  tokenCache.set(cacheKey, access);
  return access;
}
