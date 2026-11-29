import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { REF, listSchema, ordersSchema, ticketAnswerSchema, type SupportOrder, type Ticket, type TicketList } from "./schemas";
import type { Locale } from "@/i18n/config";

export type ListData = { state: "signedOut" } | { state: "error" } | { state: "ready"; list: TicketList };
export type TicketData = { state: "signedOut" } | { state: "error" } | { state: "notFound" } | { state: "ready"; ticket: Ticket };
export type NewData = { state: "signedOut" } | { state: "error" } | { state: "ready"; orders: SupportOrder[] };

async function call(path: string, locale: Locale) {
  await connection(); // per-request data: say so before anything reads the clock
  const token = await readSessionToken();
  if (!token) return null;
  const up = await apiCall(path, { method: "GET", locale, token, visitor: await visitorFor(await headers()), timeoutMs: 15_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return null;
  }
  return up;
}

/** The customer's tickets for the list page's first paint. Personal and never cached: call only inside <Suspense>. */
export async function loadTickets(locale: Locale, status: string | null, q: string, page: number): Promise<ListData> {
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (q) qs.set("q", q);
  if (page > 1) qs.set("page", String(page));
  const up = await call(`/support/tickets${qs.size ? `?${qs}` : ""}`, locale);
  if (!up) return { state: "signedOut" };
  const parsed = listSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", list: parsed.data } : { state: "error" };
}

/** One of the customer's tickets. A reference that is not theirs (or does not exist) is "notFound", the same for both. */
export async function loadTicket(locale: Locale, ref: string): Promise<TicketData> {
  if (!REF.test(ref)) return { state: "notFound" };
  const up = await call(`/support/tickets/${ref}`, locale);
  if (!up) return { state: "signedOut" };
  if (up.status === 404) return { state: "notFound" };
  const parsed = ticketAnswerSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", ticket: parsed.data.ticket } : { state: "error" };
}

/** What the "new ticket" form needs: the customer's recent orders for the picker. */
export async function loadNewTicket(locale: Locale): Promise<NewData> {
  const up = await call("/support/orders", locale);
  if (!up) return { state: "signedOut" };
  const parsed = ordersSchema.safeParse(up.data);
  return up.ok && parsed.success ? { state: "ready", orders: parsed.data.items } : { state: "error" };
}
