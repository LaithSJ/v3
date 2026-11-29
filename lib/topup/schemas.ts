import { z } from "zod";

/**
 * Direct top-up answers of /v3/topups*, as the website accepts them. Unknown keys are dropped; a wrong shape fails the call
 * (502) instead of showing the customer something half-true. Money is USD.
 */
const money = z.number().finite();

export const topupBrandSchema = z.object({
  slug: z.string().min(1).max(120),
  name: z.string().min(1).max(120),
  categorySlug: z.string().max(120),
  products: z.number().int().min(0),
  fromPrice: money,
  image: z.string().nullable(),
});
export type TopupBrandTile = z.infer<typeof topupBrandSchema>;
export const topupBrandsSchema = z.object({ brands: z.array(topupBrandSchema).max(200) });

export const topupFieldSchema = z.object({
  key: z.string().regex(/^[A-Za-z0-9_]{1,40}$/),
  label: z.string().max(80),
  type: z.enum(["text", "select"]),
  options: z.array(z.object({ value: z.string().max(80), label: z.string().max(80) })).max(50).nullable(),
});
export type TopupField = z.infer<typeof topupFieldSchema>;

export const topupItemSchema = z.object({
  id: z.number().int(),
  name: z.string().max(200),
  faceValue: money.nullable(),
  faceUnit: z.string().max(20).nullable(),
  price: money,
  regionId: z.number().int().nullable(),
  subBrandId: z.number().int().nullable(),
  fields: z.array(topupFieldSchema).max(10),
  checksPlayer: z.boolean(),
  /** Packs per order, from what the supplier sells (min..max). */
  minQuantity: z.number().int().min(1).max(1000),
  maxQuantity: z.number().int().min(1).max(1000),
  unitsPerPack: z.number().int().min(1),
});
export type TopupItem = z.infer<typeof topupItemSchema>;

export const topupPageSchema = z.object({
  brand: z.object({ slug: z.string(), name: z.string(), categorySlug: z.string(), image: z.string().nullable() }),
  regions: z
    .array(z.object({ id: z.number().int(), name: z.string().max(120), subBrands: z.array(z.object({ id: z.number().int(), name: z.string().max(120) })).max(100) }))
    .max(100),
  items: z.array(topupItemSchema).min(1).max(300),
});
export type TopupPage = z.infer<typeof topupPageSchema>;

export const ORDER_STATUSES = ["pending", "processing", "completed", "failed", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const topupOrderSchema = z.object({
  number: z.string().regex(/^[A-Za-z0-9-]{4,40}$/),
  status: z.enum(ORDER_STATUSES),
  name: z.string().nullable(),
  brand: z.object({ slug: z.string(), name: z.string(), image: z.string().nullable() }).nullable(),
  price: money,
  currency: z.string().max(8),
  quantity: z.number().int().min(1),
  createdAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  fields: z.array(z.object({ label: z.string().max(80), value: z.string().max(200) })).max(10).optional(),
});
export type TopupOrder = z.infer<typeof topupOrderSchema>;

export const placedSchema = z.object({ order: topupOrderSchema, balance: money });
export const orderOnlySchema = z.object({ order: topupOrderSchema });
export const ordersPageSchema = z.object({ items: z.array(topupOrderSchema).max(50), page: z.number().int(), pages: z.number().int(), total: z.number().int() });
export type OrdersPage = z.infer<typeof ordersPageSchema>;

/** What the browser may send to POST /api/topups. Anything else is refused; no price is ever accepted. */
export const DIGITS = /^[0-9]{1,40}$/;
export const placeSchema = z
  .object({
    locale: z.enum(["en", "ar"]),
    denominationId: z.number().int().min(1).max(2_000_000_000),
    fields: z.record(z.string().regex(/^[A-Za-z0-9_]{1,40}$/), z.string().trim().min(1).max(120)).refine((f) => Object.keys(f).length >= 1 && Object.keys(f).length <= 10, "fields"),
    quantity: z.number().int().min(1).max(1000),
    paymentMethod: z.enum(["wallet", "binance"]),
    idempotencyKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
    orderId: z.string().regex(DIGITS).optional(),
    binanceId: z.string().regex(DIGITS).optional(),
    turnstile_token: z.string().min(1).max(4096).optional(),
  })
  .strict()
  .refine((v) => v.paymentMethod !== "binance" || (v.orderId && v.binanceId), "binance ids");
