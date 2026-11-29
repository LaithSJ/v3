import { z } from "zod";

/**
 * "My orders" (GET /v3/orders) as the website accepts it. Unknown keys are dropped, a wrong shape fails the call. Never a code, a
 * supplier id or a failure reason: the API does not send them and this schema would drop them anyway.
 */
export const ORDER_TYPES = ["card", "range", "topup"] as const;
export const DISPLAY_STATUSES = ["ready", "processing", "waiting", "failed", "refunded"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];
export type DisplayStatus = (typeof DISPLAY_STATUSES)[number];

export const accountOrderSchema = z.object({
  type: z.enum(ORDER_TYPES),
  id: z.number().int(),
  number: z.string().min(1).max(60),
  orderId: z.number().int().nullable(),
  title: z.string().max(200),
  detail: z.string().max(300),
  target: z.string().max(80).nullable(),
  brand: z.object({ slug: z.string().max(120), name: z.string().max(200), image: z.string().nullable() }).nullable(),
  quantity: z.number().int().min(1),
  total: z.number().finite(),
  currency: z.string().max(8),
  paymentMethod: z.string().max(80),
  status: z.enum(DISPLAY_STATUSES),
  createdAt: z.string().nullable(),
});
export type AccountOrder = z.infer<typeof accountOrderSchema>;

const counts = z.object({ all: z.number().int(), ready: z.number().int(), processing: z.number().int(), failed: z.number().int(), refunded: z.number().int() });
export type OrderCounts = z.infer<typeof counts>;

export const accountOrdersSchema = z.object({
  items: z.array(accountOrderSchema).max(50),
  counts,
  page: z.number().int().min(1),
  pages: z.number().int().min(1),
  total: z.number().int().min(0),
});
export type AccountOrdersPage = z.infer<typeof accountOrdersSchema>;

export const STATUS_FILTERS = ["ready", "processing", "failed", "refunded"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

/** What the list may be filtered by. Everything is checked; anything unknown is dropped, never forwarded. */
export type OrdersQuery = { status: StatusFilter | null; type: OrderType | null; q: string; page: number };

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;
const first = (raw: Raw, key: string): string | undefined => {
  const v = raw instanceof URLSearchParams ? (raw.get(key) ?? undefined) : raw[key];
  return Array.isArray(v) ? v[0] : v;
};

export function parseOrdersQuery(raw: Raw): OrdersQuery {
  const status = first(raw, "status");
  const type = first(raw, "type");
  const page = Number(first(raw, "page"));
  const q = (first(raw, "q") ?? "").replace(/[\u0000-\u001F\u007F]+/g, " ").trim().slice(0, 60);
  return {
    status: (STATUS_FILTERS as readonly string[]).includes(status ?? "") ? (status as StatusFilter) : null,
    type: (ORDER_TYPES as readonly string[]).includes(type ?? "") ? (type as OrderType) : null,
    q,
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

export function ordersQueryString(o: OrdersQuery): string {
  const p = new URLSearchParams();
  if (o.status) p.set("status", o.status);
  if (o.type) p.set("type", o.type);
  if (o.q) p.set("q", o.q);
  if (o.page > 1) p.set("page", String(o.page));
  return p.toString();
}

/** A selected order's key in `?order=`: the order number (card/open-amount numbers and top-up numbers never collide). */
export const ORDER_KEY = /^[A-Za-z0-9-]{4,60}$/;
