import { z } from "zod";

/** What the browser may send to /api/checkout/*. Anything else is refused. Prices are never accepted: the API works them out. */
const locale = z.enum(["en", "ar"]);
const id = z.number().int().min(1).max(2_000_000_000);
const qty = z.number().int().min(1).max(500);

export const cartSyncSchema = z
  .object({
    locale,
    replace: z.boolean().optional(),
    items: z.array(z.object({ denominationId: id, quantity: qty }).strict()).max(50),
  })
  .strict();
export const quantitySchema = z.object({ locale, quantity: qty }).strict();
/** The prices the browser last showed are only compared by the API (never used to charge). */
export const revalidateSchema = z
  .object({ locale, items: z.array(z.object({ denominationId: id, price: z.number().finite().min(0).max(10_000_000) }).strict()).max(100) })
  .strict();
export const localeBody = z.object({ locale }).strict();
export const paySchema = z
  .object({
    locale,
    methodId: id,
    fields: z.record(z.string().max(40), z.string().max(200)).refine((f) => Object.keys(f).length <= 8, "too many fields").optional(),
  })
  .strict();

/** What the API answers, as the browser may see it. Parsing drops every key not listed here. */
const money = z.number().finite();
const named = z.object({ slug: z.string(), name: z.string() });

export const cartLineSchema = z.object({
  denominationId: id,
  available: z.boolean(),
  slug: z.string().optional(),
  name: z.string().nullable().optional(),
  brand: named.optional(),
  category: named.optional(),
  faceValue: z.object({ amount: money, unit: z.string() }).nullable().optional(),
  image: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  quantity: z.number().int(),
  unitPrice: money.optional(),
  unitPriceBeforeDiscount: money.nullable().optional(),
  lineTotal: money.optional(),
});
export const cartSchema = z.object({
  items: z.array(cartLineSchema),
  itemCount: z.number().int(),
  subtotal: money,
  currency: z.literal("USD"),
  canCheckout: z.boolean(),
  qtyLimit: z.number().int(),
  skipped: z.array(z.number()).optional(),
});

export const methodSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  disabled: z.boolean(),
  msg: z.string().nullable(),
  balanceLabel: z.string().nullable().optional(),
  balance: money.nullable().optional(),
  kycStatus: z.string().optional(),
  kycRejectionReasons: z.array(z.string()).optional(),
});
export const methodsSchema = z.object({ methods: z.array(methodSchema) });

export const widgetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("label"), label: z.string(), value: z.string(), isTotal: z.boolean() }),
  z.object({ type: z.literal("separator") }),
  z.object({
    type: z.enum(["text", "number"]),
    name: z.string(),
    label: z.string(),
    required: z.boolean(),
    disabled: z.boolean(),
    min: z.number().nullable().optional(),
    max: z.number().nullable().optional(),
    value: z.string().nullable(),
  }),
  z.object({ type: z.literal("info"), label: z.string().nullable().optional(), text: z.string().nullable().optional() }),
  z.object({ type: z.literal("button"), label: z.string() }),
]);
export const settingsSchema = z.object({
  widgets: z.array(widgetSchema),
  totals: z.object({ currency: z.literal("USD"), subtotal: money, fees: money, feesLabel: z.string().nullable().optional(), total: money }),
});

/** The API's last look at the cart before checkout. No supplier id, stock number or API text reaches the browser. */
export const revalidateAnswerSchema = z.object({
  items: z.array(
    z.object({
      denominationId: id,
      quantity: z.number().int(),
      status: z.enum(["ok", "price_changed", "unavailable"]),
      price: money.nullable(),
      previousPrice: money.optional(),
    }),
  ),
  allOk: z.boolean(),
  total: money,
  currency: z.literal("USD"),
});

export const paidSchema = z.object({ orderId: z.number().int().nullable(), gatewayUrl: z.string().nullable() });

export type ServerCart = z.infer<typeof cartSchema>;
export type ServerCartLine = z.infer<typeof cartLineSchema>;
export type PayMethod = z.infer<typeof methodSchema>;
export type PayWidget = z.infer<typeof widgetSchema>;
export type MethodSettings = z.infer<typeof settingsSchema>;
export type Paid = z.infer<typeof paidSchema>;
export type Revalidated = z.infer<typeof revalidateAnswerSchema>;
