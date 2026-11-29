import { z } from "zod";

/**
 * The support answers of /v3/support/*, as the website accepts them. Unknown keys are dropped; a wrong shape fails the call (502)
 * instead of showing the customer something half-true. Message text is plain text: the page renders it as text, never as HTML.
 */
export const CATEGORIES = ["order_amount_incorrect", "amount_deducted_incorrect", "order_refunded", "order_pending_too_long", "general_order_issue", "code_issue", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
/** Categories the API requires an order for (the old form's rule). */
export const ORDER_CATEGORIES: readonly Category[] = ["order_amount_incorrect", "amount_deducted_incorrect", "order_refunded", "order_pending_too_long", "general_order_issue", "code_issue"];

export const STATUSES = ["open", "waiting_you", "answered", "closed"] as const;
export type TicketStatus = (typeof STATUSES)[number];

export const MAX_BODY = 5000;
export const MAX_SUBJECT = 100;
export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const REF = /^TCK-[0-9A-Z]{10,30}$/;

const iso = z.string().max(40).nullable();

export const ticketSummarySchema = z.object({
  ref: z.string().regex(REF),
  category: z.enum(CATEGORIES),
  subject: z.string().max(255),
  status: z.enum(STATUSES),
  orderId: z.number().int().nullable(),
  lastFrom: z.enum(["you", "support"]).nullable(),
  createdAt: iso,
  updatedAt: iso,
});
export type TicketSummary = z.infer<typeof ticketSummarySchema>;

export const listSchema = z.object({
  items: z.array(ticketSummarySchema).max(50),
  counts: z.object({ open: z.number().int(), waiting_you: z.number().int(), answered: z.number().int(), closed: z.number().int(), all: z.number().int() }),
  page: z.number().int().min(1),
  pages: z.number().int().min(1),
  total: z.number().int().min(0),
});
export type TicketList = z.infer<typeof listSchema>;

export const attachmentSchema = z.object({ id: z.number().int(), name: z.string().max(120), size: z.number().int().min(0) });
export const messageSchema = z.object({
  from: z.enum(["you", "support"]),
  body: z.string().max(MAX_BODY + 100),
  createdAt: iso,
  attachments: z.array(attachmentSchema).max(10),
});
export const ticketSchema = ticketSummarySchema.extend({
  order: z.object({ id: z.number().int(), number: z.string().max(60), status: z.string().max(30), createdAt: iso }).nullable(),
  code: z.string().max(300).nullable(),
  canReply: z.boolean(),
  messages: z.array(messageSchema).max(200),
});
export type Ticket = z.infer<typeof ticketSchema>;
export type TicketMessage = z.infer<typeof messageSchema>;

export const ticketAnswerSchema = z.object({ ticket: ticketSchema, duplicate: z.boolean().optional() });
export const ordersSchema = z.object({
  items: z.array(z.object({ id: z.number().int(), number: z.string().max(60), title: z.string().max(120), status: z.string().max(30), total: z.number(), currency: z.string().max(8), createdAt: iso })).max(30),
});
export type SupportOrder = z.infer<typeof ordersSchema>["items"][number];
export const codesSchema = z.object({ items: z.array(z.object({ id: z.number().int(), masked: z.string().max(300), name: z.string().max(120) })).max(50) });
export type SupportCode = z.infer<typeof codesSchema>["items"][number];

export const localeSchema = z.enum(["en", "ar"]);
