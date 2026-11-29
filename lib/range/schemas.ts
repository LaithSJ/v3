import { z } from "zod";

/**
 * Open-amount ("range") answers of /v3/ranges*, as the website accepts them. Unknown keys are dropped; a wrong shape fails the call
 * (502). Money the customer pays is USD; `min`/`max`/`amount` are in the product's own currency (USD, AED...).
 */
const money = z.number().finite();

export const rangeItemSchema = z.object({
  id: z.number().int().min(1),
  slug: z.string().min(1).max(160),
  name: z.string().min(1).max(200),
  brand: z.object({ slug: z.string(), name: z.string(), categorySlug: z.string(), image: z.string().nullable() }),
  currency: z.string().min(1).max(8),
  min: money,
  max: money,
  /** 1 = whole amounts only; 0.01 = cents allowed. */
  step: z.union([z.literal(1), z.literal(0.01)]),
  fromPrice: money,
});
export type RangeItem = z.infer<typeof rangeItemSchema>;
export const rangeListSchema = z.object({ items: z.array(rangeItemSchema).max(200) });
export const rangeProductSchema = rangeItemSchema.extend({ about: z.string().nullable(), redeem: z.string().nullable() });
export type RangeProduct = z.infer<typeof rangeProductSchema>;

export const quoteSchema = z.object({ amount: money, total: money });

export const rangePlacedSchema = z.object({
  orderId: z.number().int().min(1),
  number: z.string().max(60),
  price: money,
  status: z.enum(["processing", "failed", "refunded"]),
});

/** What the browser may send to POST /api/ranges. No price is ever accepted: the API prices the amount from its own database. */
export const DIGITS = /^[0-9]{1,40}$/;
export const placeSchema = z
  .object({
    locale: z.enum(["en", "ar"]),
    denominationId: z.number().int().min(1).max(2_000_000_000),
    amount: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/),
    paymentMethod: z.enum(["wallet", "binance"]),
    idempotencyKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
    orderId: z.string().regex(DIGITS).optional(),
    binanceId: z.string().regex(DIGITS).optional(),
    turnstile_token: z.string().min(1).max(4096).optional(),
  })
  .strict()
  .refine((v) => v.paymentMethod !== "binance" || (v.orderId && v.binanceId), "binance ids");
