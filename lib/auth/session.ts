import "server-only";
import { cookies } from "next/headers";

/**
 * The login session: the backend's JWT in an httpOnly cookie. Browser JavaScript can never read it,
 * so a script injected into a page cannot steal the session (the current site keeps the token in
 * localStorage). In production the cookie is `__Host-` prefixed: Secure, Path=/, no Domain, so
 * sibling subdomains cannot set or overwrite it.
 */
const PROD = process.env.NODE_ENV === "production";
export { SESSION_COOKIE } from "./cookie";
import { SESSION_COOKIE } from "./cookie";
/** Browser-side lifetime. The backend's own token may live longer; this is the cap we honour. */
const MAX_AGE = 14 * 24 * 60 * 60;

export async function readSessionToken(): Promise<string | undefined> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return value && value.length < 4096 ? value : undefined;
}

export async function writeSession(token: string, expiresInSeconds: number) {
  const maxAge = Math.max(60, Math.min(MAX_AGE, expiresInSeconds || MAX_AGE));
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: PROD, sameSite: "lax", path: "/", maxAge });
}

export async function clearSession() {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, secure: PROD, sameSite: "lax", path: "/", maxAge: 0 });
}
