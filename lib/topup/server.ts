import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { methodsSchema, summarySchema } from "@/lib/wallet/schemas";
import type { Locale } from "@/i18n/config";
import { orderOnlySchema, ordersPageSchema, type OrdersPage, type TopupOrder } from "./schemas";

export type BinancePay = { payTo: string; min: number; max: number };
export type PayData = { state: "signedOut" } | { state: "ready"; balance: number; binance: BinancePay | null };

/**
 * What the top-up form needs about the signed-in customer: the wallet balance and, when this visitor may pay with Binance (the
 * API hides it in the UAE), where to send the payment. Personal: call inside <Suspense>, never from a cached scope. If the
 * methods list cannot be read the form simply offers the wallet; a balance that cannot be read is an error to show.
 */
export async function loadPay(locale: Locale): Promise<PayData | { state: "error" }> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const visitor = await visitorFor(await headers());
  const call = (path: string) => apiCall(path, { method: "GET", locale, token, visitor, timeoutMs: 15_000 });
  const [w, m] = await Promise.all([call("/wallet"), call("/wallet/methods")]);
  if (w.status === 401 || w.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  const summary = summarySchema.safeParse(w.data);
  if (!w.ok || !summary.success) return { state: "error" };
  const methods = m.ok ? methodsSchema.safeParse(m.data) : null;
  const b = methods?.success ? methods.data.methods.find((x) => x.kind === "binance") : undefined;
  return { state: "ready", balance: summary.data.balance, binance: b ? { payTo: b.payTo, min: b.min, max: b.max } : null };
}

export type OrderData = { state: "signedOut" } | { state: "missing" } | { state: "error" } | { state: "ready"; order: TopupOrder };

/** One order of the signed-in customer, for the status page's first paint. 404 (also someone else's order) is "missing". */
export async function loadOrder(locale: Locale, number: string): Promise<OrderData> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const up = await apiCall(`/topups-orders/${encodeURIComponent(number)}`, { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  if (up.status === 404) return { state: "missing" };
  const parsed = orderOnlySchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", order: parsed.data.order } : { state: "error" };
}

export type OrdersData = { state: "signedOut" } | { state: "error" } | { state: "ready"; page: OrdersPage };

export async function loadOrders(locale: Locale, page: number): Promise<OrdersData> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const up = await apiCall(`/topups-orders?page=${page}`, { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  const parsed = ordersPageSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", page: parsed.data } : { state: "error" };
}
