import { z } from "zod";
import { sanitizeHtml } from "@/lib/sanitize";

/** What the browser may send to /api/order/*. Anything else is refused. */
const locale = z.enum(["en", "ar"]);
export const revealBodySchema = z
  .object({
    locale,
    orderId: z.number().int().min(1).max(2_000_000_000),
    revealToken: z.string().regex(/^[A-Za-z0-9]{20,80}$/),
    onlyAlreadySeen: z.boolean().optional(),
  })
  .strict();

/** What the API answers, as the browser may see it. Parsing drops every key not listed here. */
/** What the page needs to draw a gift card (the same props the product and cart pages give `GiftCard`). */
const artSchema = z
  .object({
    brandSlug: z.string(),
    brandName: z.string(),
    categorySlug: z.string(),
    faceValue: z.object({ amount: z.number().finite(), unit: z.string() }).nullable(),
    seed: z.string(),
    /** The denomination's own picture, when it has one (https only; anything else is dropped and the "no image" card is drawn). */
    image: z.string().url().max(500).refine((u) => u.startsWith("https://"), "https only").nullable().optional().catch(null),
    region: z.string().nullable().optional(),
    /** The brand's how-to-redeem text, cleaned on the server (allowlisted tags only) before it reaches the browser. */
    redeem: z.string().nullable().optional().transform((v) => (v ? sanitizeHtml(v) || null : null)),
  })
  .nullable()
  .optional();
export type CardArt = NonNullable<z.infer<typeof artSchema>>;

/** What the `purchase` analytics event needs: numbers in USD from the order's own rows. No customer data, no code. */
const analyticsSchema = z
  .object({
    currency: z.literal("USD"),
    kind: z.enum(["card", "range", "direct"]),
    value: z.number().finite(),
    items: z.array(z.object({ id: z.number().int(), name: z.string(), brand: z.string(), category: z.string(), price: z.number().finite(), quantity: z.number().int().min(1) })).max(100),
  })
  .nullable()
  .optional()
  .catch(null);

export const orderInfoSchema = z.object({
  order: z.object({
    orderId: z.number().int(),
    orderStatus: z.string(),
    orderDate: z.string(),
    orderPending: z.boolean(),
    orderCompleted: z.boolean(),
    orderFailed: z.boolean(),
    orderRefunded: z.boolean(),
    orderPrecessing: z.boolean(),
  }),
  customer: z.object({ name: z.string(), email: z.string() }),
  payment: z.object({
    method: z.string(),
    status: z.string(),
    totals: z.array(z.object({ label: z.string(), value: z.string(), isTotal: z.boolean() })),
  }),
  type: z.string(),
  items: z.array(
    z.object({
      art: artSchema,
      name: z.string(),
      brandName: z.string().nullable(),
      playerId: z.string().nullable(),
      quantity: z.number().int(),
      price: z.string(),
      total: z.string(),
      status: z.string().nullable(),
    }),
  ),
  requestedQuantity: z.number().int(),
  timeline: z.object({ placed: z.string().nullable(), paid: z.string().nullable(), codes: z.string().nullable(), ready: z.string().nullable() }),
  analytics: analyticsSchema,
});
export type OrderInfo = z.infer<typeof orderInfoSchema>;

const counts = {
  orderRequestedCodesQuantity: z.number().int().optional(),
  orderPurchasedCodesQuantity: z.number().int().optional(),
  orderPendingCodesQuantity: z.number().int().optional(),
  orderCancelledCodesQuantity: z.number().int().optional(),
  newCodesReadyCount: z.number().int().optional(),
};
/** Whether the customer must prove it is them (authenticator code or passkey) before codes are shown, and with what. */
export const stepUpSchema = z.object({ required: z.boolean(), fresh: z.boolean(), methods: z.array(z.enum(["totp", "passkey"])).max(2) });
export const stepUpFreshSchema = z.object({ fresh: z.boolean() });
export const stepUpOptionsSchema = z.object({ options: z.record(z.string(), z.unknown()), challengeId: z.string().min(1).max(200) });
export const stepUpTotpBody = z
  .object({ locale, code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().trim().min(8).max(20).regex(/^[A-Za-z0-9 -]+$/).optional() })
  .strict()
  .refine((b) => (b.code === undefined) !== (b.recoveryCode === undefined));
export const stepUpPasskeyBody = z.object({ locale, challengeId: z.string().min(1).max(200), credential: z.record(z.string(), z.unknown()) }).strict();
/** A code that could not be delivered: what it was, what came back to the wallet, and whether the refund is already stamped. */
export const cancelledCodeSchema = z.object({ name: z.string().max(200), amount: z.number().finite().min(0), refunded: z.boolean(), art: artSchema });
export type CancelledCode = z.infer<typeof cancelledCodeSchema>;
export const codesInfoSchema = z.object({ ...counts, fetchOrderCodes: z.boolean(), revealToken: z.string(), stepUp: stepUpSchema.optional(), cancelledCodes: z.array(cancelledCodeSchema).max(50).optional().catch([]) });
export type CodesInfo = z.infer<typeof codesInfoSchema>;

export const revealedSchema = z.object({
  ...counts,
  revealToken: z.string(),
  orderCodes: z.array(
    z.object({
      art: artSchema,
      codeId: z.number().int(),
      codeDenominationName: z.string(),
      codeCardNumber: z.string(),
      codeSerialNumber: z.string(),
      codeExpiryDate: z.string(),
    }),
  ),
});
export type Revealed = z.infer<typeof revealedSchema>;
export type OrderCode = Revealed["orderCodes"][number];
