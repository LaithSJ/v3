import "server-only";
import { cookies } from "next/headers";
import { CHALLENGE_COOKIE } from "./cookie";

/** The pending second-step id of a half-finished sign-in. Lives in an httpOnly cookie for as long as the API honours it (five minutes). */
const PROD = process.env.NODE_ENV === "production";
const MAX_AGE = 15 * 60; // the API extends a challenge to 15 minutes once, for the emailed lost-device code

export async function readChallenge(): Promise<string | undefined> {
  const value = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  return value && /^[A-Za-z0-9]{20,100}$/.test(value) ? value : undefined;
}

export async function writeChallenge(id: string, expiresInSeconds: number) {
  const maxAge = Math.max(60, Math.min(MAX_AGE, expiresInSeconds || 300));
  (await cookies()).set(CHALLENGE_COOKIE, id, { httpOnly: true, secure: PROD, sameSite: "strict", path: "/", maxAge });
}

export async function clearChallenge() {
  (await cookies()).set(CHALLENGE_COOKIE, "", { httpOnly: true, secure: PROD, sameSite: "strict", path: "/", maxAge: 0 });
}
