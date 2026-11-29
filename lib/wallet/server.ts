import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import type { Locale } from "@/i18n/config";
import { fundRequestsSchema, methodsSchema, summarySchema, type FundMethod, type FundPage, type WalletSummary } from "./schemas";

export type FundData =
  | { state: "signedOut" }
  | { state: "error" }
  | { state: "ready"; summary: WalletSummary; methods: FundMethod[] };

/**
 * Everything the "Add funds" page starts with, read on the server for the signed-in customer: balance and the methods this visitor may
 * use (with the live rate; the UAE rule is applied by the API from the visitor's country). History is its own page (loadFundHistory).
 * Personal and never cached: call it only inside <Suspense>, outside any `use cache` scope.
 */
export async function loadFundData(locale: Locale): Promise<FundData> {
  await connection(); // per-request data: say so before anything reads the clock
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const visitor = await visitorFor(await headers());
  const call = (path: string) => apiCall(path, { method: "GET", locale, token, visitor, timeoutMs: 15_000 });
  const [s, m] = await Promise.all([call("/wallet"), call("/wallet/methods")]);
  if ([s, m].some((u) => u.status === 401 || u.status === 430)) {
    await clearSession();
    return { state: "signedOut" };
  }
  const summary = summarySchema.safeParse(s.data);
  const methods = methodsSchema.safeParse(m.data);
  if (!s.ok || !m.ok || !summary.success || !methods.success) return { state: "error" };
  return { state: "ready", summary: summary.data, methods: methods.data.methods };
}

export type HistoryData = { state: "signedOut" } | { state: "error" } | { state: "ready"; page: FundPage };

/** One page of the signed-in customer's fund requests for the history page's first paint. Personal: call inside <Suspense>. */
export async function loadFundHistory(locale: Locale, page: number): Promise<HistoryData> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const up = await apiCall(`/wallet/fund-requests?page=${page}`, { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  const parsed = fundRequestsSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", page: parsed.data } : { state: "error" };
}
