import { z } from "zod";

/** What the browser may send to /api/auth/*. Anything else is dropped; wrong shapes are refused. */
const email = z.string().trim().min(3).max(254).refine((v) => !/\s/.test(v) && v.includes("@"), "email");
// the backend enforces the real rules (and bcrypt's 72-byte limit); here only sane bounds against abuse
const password = z.string().min(1).max(200);
const code = z.string().regex(/^\d{6}$/);
const token = z.string().min(1).max(4096);
const locale = z.enum(["en", "ar"]);

export const loginSchema = z.object({ locale, email, password, turnstile_token: token.optional() }).strict();

export const registerSchema = z
  .object({
    locale,
    email,
    password,
    recaptcha_token: token.optional(),
    turnstile_token: token.optional(),
    device_id: z.string().max(64).optional(),
    device_fingerprint: z.string().max(128).optional(),
    device_timezone: z.string().max(64).optional(),
    website: z.string().max(200).optional(), // hidden decoy field: a human leaves it empty
  })
  .strict();

export const otpVerifySchema = z.object({ locale, email, otp: code }).strict();
export const otpResendSchema = z.object({ locale, email, turnstile_token: token.optional() }).strict();
export const forgotSchema = z.object({ locale, email, turnstile_token: token.optional() }).strict();
export const resetPinSchema = z.object({ locale, email, token: code, secret: z.string().max(40).optional() }).strict();
export const resetSchema = z.object({ locale, email, token: code, secret: z.string().max(40).optional(), password }).strict();
export const localeOnly = z.object({ locale }).strict();
