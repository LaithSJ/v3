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
    region: z.string().nullable().optional(),
    /** The brand's how-to-redeem text, cleaned on the server (allowlisted tags only) before it reaches the browser. */
    redeem: z.string().nullable().optional().transform((v) => (v ? sanitizeHtml(v) || null : null)),
  })
  .nullable()
  .optional();
export type CardArt = NonNullable<z.infer<typeof artSchema>>;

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
});
export type OrderInfo = z.infer<typeof orderInfoSchema>;

const counts = {
  orderRequestedCodesQuantity: z.number().int().optional(),
  orderPurchasedCodesQuantity: z.number().int().optional(),
  orderPendingCodesQuantity: z.number().int().optional(),
  orderCancelledCodesQuantity: z.number().int().optional(),
  newCodesReadyCount: z.number().int().optional(),
};
export const codesInfoSchema = z.object({ ...counts, fetchOrderCodes: z.boolean(), revealToken: z.string() });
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
