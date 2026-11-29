import { z } from "zod";

/**
 * The wallet answers of /v3/wallet/*, as the website accepts them. Unknown keys are dropped; a wrong shape fails the call
 * (502) instead of showing the customer something half-true. Money is USD unless a field says otherwise.
 */
const money = z.number().finite();

export const fundItemSchema = z.object({
  id: z.number().int(),
  reference: z.string().max(120),
  /** `clvrpay_discontinued` for old ClvrPay rows; any other value is the method's own name. */
  method: z.string().max(60),
  status: z.enum(["pending", "approved", "rejected"]),
  amount: money,
  currency: z.string().max(8),
  chargedAmount: money.nullable(),
  chargedCurrency: z.string().max(8).nullable(),
  rate: money.nullable(),
  createdAt: z.string().nullable(),
});
export type FundItem = z.infer<typeof fundItemSchema>;

export const summarySchema = z.object({
  balance: money,
  currency: z.string().max(8),
  pendingCount: z.number().int().min(0),
  pending: z.array(fundItemSchema).max(5),
});
export type WalletSummary = z.infer<typeof summarySchema>;

const fieldSchema = z.object({
  name: z.string().max(40),
  type: z.string().max(20),
  required: z.boolean(),
  maxLength: z.number().int().optional(),
  maxBytes: z.number().int().optional(),
  accept: z.array(z.string().max(40)).max(8).optional(),
});

export const fundMethodSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(["manual", "binance"]),
  min: money,
  max: money,
  fee: money,
  /** What the customer pays in: EGP for the manual methods, USD for Binance. */
  currency: z.string().max(8),
  /** Units of `currency` per 1 USD; null when the method is paid in USD. */
  rate: money.nullable(),
  /** Where the customer sends the money (a phone number, a handle or a Binance Pay ID). */
  payTo: z.string().max(120),
  proof: z.boolean(),
  processing: z.enum(["review", "verify"]),
  fields: z.array(fieldSchema).max(8),
});
export type FundMethod = z.infer<typeof fundMethodSchema>;

export const methodsSchema = z.object({ currency: z.string().max(8), methods: z.array(fundMethodSchema).max(12) });

const paged = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item).max(50), page: z.number().int().min(1), pages: z.number().int().min(0), total: z.number().int().min(0) });
export const fundRequestsSchema = paged(fundItemSchema);
export type FundPage = z.infer<typeof fundRequestsSchema>;

export const fundedSchema = z.object({
  id: z.number().int().optional(),
  status: z.enum(["pending", "approved"]),
  method: z.string().max(40),
  amount: money,
  chargedAmount: money.optional(),
  chargedCurrency: z.string().max(8).optional(),
  rate: money.optional(),
  balance: money.optional(),
  createdAt: z.string().nullable().optional(),
});
export type Funded = z.infer<typeof fundedSchema>;

// ---- what the browser may send ----------------------------------------------------------------

export const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/;
export const MOBILE = /^[0-9+\s-]{7,20}$/;
export const DIGITS = /^\d{1,40}$/;
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

const token = z.string().min(1).max(4096);
export const binanceSchema = z
  .object({
    locale: z.enum(["en", "ar"]),
    amount: z.string().regex(AMOUNT),
    orderId: z.string().trim().regex(DIGITS),
    binanceId: z.string().trim().regex(DIGITS),
    turnstile_token: token.optional(),
  })
  .strict();
