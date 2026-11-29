import { z } from "zod";

/**
 * What the browser may send to /api/{contact,bulk,documentation}: the same four fields on every form (as on the
 * current site), a hidden decoy a human leaves empty, and the Turnstile token once the API has asked for one.
 * Limits mirror the API's (name and subject 150, email 190, message 5000); control characters are refused
 * (line breaks and tabs stay allowed in the message). The API checks everything again.
 */
export const MAX = { name: 150, email: 190, subject: 150, message: 5000 } as const;

const noControl = (v: string) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v);
const noControlOrBreak = (v: string) => !/[\u0000-\u001F\u007F]/.test(v);
const email = z
  .string()
  .trim()
  .min(3)
  .max(MAX.email)
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), "email");

export const FORM_FIELDS = ["name", "email", "subject", "message"] as const;
export type FormField = (typeof FORM_FIELDS)[number];

export const formSchema = z
  .object({
    locale: z.enum(["en", "ar"]),
    name: z.string().trim().min(1).max(MAX.name).refine(noControl, "control"),
    email,
    subject: z.string().trim().min(1).max(MAX.subject).refine(noControlOrBreak, "control"),
    message: z.string().trim().min(1).max(MAX.message).refine(noControl, "control"),
    website: z.string().max(200).optional(), // hidden decoy field
    turnstile_token: z.string().min(1).max(4096).optional(),
  })
  .strict();

/** A free-text form is larger than an auth form: 5000 characters of Arabic are about 10 KB. */
export const FORM_BODY_LIMIT = 32 * 1024;
