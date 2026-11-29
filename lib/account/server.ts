import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import type { Locale } from "@/i18n/config";
import { accountOrdersSchema, ordersQueryString, type AccountOrdersPage, type OrdersQuery } from "./orders";

export type AccountOrdersData = { state: "signedOut" } | { state: "error" } | { state: "ready"; page: AccountOrdersPage };

/**
 * One page of the signed-in customer's orders for the first paint. Personal: call inside <Suspense>, never from a cached scope
 * and never cached across users (always the customer's own token, `no-store`).
 */
export async function loadAccountOrders(locale: Locale, query: OrdersQuery): Promise<AccountOrdersData> {
  await connection();
  const token = await readSessionToken();
  if (!token) return { state: "signedOut" };
  const qs = ordersQueryString(query);
  const up = await apiCall(`/orders${qs ? `?${qs}` : ""}`, { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return { state: "signedOut" };
  }
  const parsed = accountOrdersSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", page: parsed.data } : { state: "error" };
}
