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


// Google: the one-time authorisation code from the popup, exchanged for the user's identity by the backend
export const googleSchema = z
  .object({
    locale,
    code: z.string().min(1).max(2048),
    turnstile_token: token.optional(),
    device_id: z.string().max(64).optional(),
    device_fingerprint: z.string().max(128).optional(),
    device_timezone: z.string().max(64).optional(),
  })
  .strict();

// Passkeys: step 1 asks for a challenge, step 2 returns the authenticator's signed answer (WebAuthn JSON, all base64url strings)
const b64 = z.string().min(1).max(4096).regex(/^[A-Za-z0-9_-]+={0,2}$/);
export const passkeyOptionsSchema = z.object({ locale, turnstile_token: token.optional() }).strict();
export const passkeyLoginSchema = z
  .object({
    locale,
    challenge_id: z.string().min(1).max(200),
    credential: z
      .object({
        id: b64,
        rawId: b64,
        type: z.literal("public-key"),
        authenticatorAttachment: z.string().max(30).nullish(),
        clientExtensionResults: z.record(z.string(), z.unknown()).optional(),
        response: z.object({ clientDataJSON: b64, authenticatorData: b64, signature: b64, userHandle: b64.nullish() }).strict(),
      })
      .strict(),
  })
  .strict();

export const otpVerifySchema = z.object({ locale, email, otp: code }).strict();
export const otpResendSchema = z.object({ locale, email, turnstile_token: token.optional() }).strict();
export const forgotSchema = z.object({ locale, email, turnstile_token: token.optional() }).strict();
export const resetPinSchema = z.object({ locale, email, token: code, secret: z.string().max(40).optional() }).strict();
export const resetSchema = z.object({ locale, email, token: code, secret: z.string().max(40).optional(), password }).strict();
export const localeOnly = z.object({ locale }).strict();

// Second step of a sign-in. The one-use id is NOT in the body: it is in an httpOnly cookie only this server reads.
const recovery = z.string().trim().min(8).max(20).regex(/^[A-Za-z0-9 -]+$/);
export const twoFactorVerifySchema = z.union([
  z.object({ locale, code, turnstile_token: token.optional() }).strict(),
  z.object({ locale, recoveryCode: recovery, turnstile_token: token.optional() }).strict(),
]) as unknown as z.ZodType<{ locale: "en" | "ar"; code?: string; recoveryCode?: string; turnstile_token?: string }>;
export const twoFactorConfirmSchema = z.object({ locale, code, turnstile_token: token.optional() }).strict();
export const twoFactorPinSchema = z.object({ locale, pin: code, turnstile_token: token.optional() }).strict();
