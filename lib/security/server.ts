import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import type { Locale } from "@/i18n/config";
import { securitySchema, type SecurityData } from "./schemas";

export type SecurityLoad = { state: "signedOut" } | { state: "error" } | { state: "ready"; data: SecurityData; passwordFresh: boolean };

/** The signed-in customer's security state, read per request (personal: call inside <Suspense>, never from a cached scope). */
export async function loadSecurity(locale: Locale): Promise<SecurityLoad> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const up = await apiCall("/security", { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  const parsed = securitySchema.safeParse(up.data);
  if (!up.ok || !parsed.success) return { state: "error" };
  const changed = parsed.data.passwordChangedAt ? new Date(parsed.data.passwordChangedAt).getTime() : 0;
  return { state: "ready", data: parsed.data, passwordFresh: changed > 0 && Date.now() - changed < 365 * 24 * 3600 * 1000 };
}
