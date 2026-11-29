import { z } from "zod";

/** The Security page's data (`GET /v3/security`) as the website accepts it. Unknown keys are dropped; a wrong shape is an error, never half-shown. */
export const passkeySchema = z.object({
  id: z.number().int(),
  name: z.string().max(60),
  transports: z.array(z.string().max(20)).max(6),
  createdAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
});
export type SecurityPasskey = z.infer<typeof passkeySchema>;

export const sessionSchema = z.object({
  id: z.number().int(),
  current: z.boolean(),
  browser: z.string().max(60).nullable(),
  platform: z.string().max(60).nullable(),
  deviceType: z.enum(["desktop", "mobile", "tablet"]).nullable(),
  method: z.enum(["password", "google", "passkey"]),
  country: z.string().length(2).nullable(),
  city: z.string().max(100).nullable(),
  ip: z.string().max(60).nullable(),
  createdAt: z.string().nullable(),
  lastSeenAt: z.string().nullable(),
});
export type SecuritySession = z.infer<typeof sessionSchema>;

export const securitySchema = z.object({
  email: z.string().max(200),
  emailVerified: z.boolean(),
  mobile: z.string().max(20).nullable(),
  mobileVerified: z.boolean(),
  signInMethod: z.enum(["email", "google", "facebook"]),
  canChangePassword: z.boolean(),
  passwordChangedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
  passkeys: z.array(passkeySchema).max(20),
  twoFactor: z
    .object({
      available: z.boolean(),
      required: z.boolean(),
      enabled: z.boolean(),
      confirmedAt: z.string().nullable(),
      recoveryLeft: z.number().int().min(0).max(50),
      resetPendingUntil: z.string().nullable(),
    })
    .optional(),
  sessions: z.array(sessionSchema).max(20),
  identity: z.object({
    required: z.boolean(),
    status: z.string().max(30).nullable(),
    verified: z.boolean(),
    reasons: z.array(z.string().max(60)).max(5),
    attempts: z.number().int().min(0),
  }),
});
export type SecurityData = z.infer<typeof securitySchema>;

export const freshSessionSchema = z.object({ token: z.string().min(20).max(4096), expiresIn: z.number().int().min(0) });
export const kycSchema = z.object({ verified: z.boolean(), widgetUrl: z.string().max(2000).nullable() });
export const optionsSchema = z.object({ options: z.record(z.string(), z.unknown()), challengeId: z.string().min(1).max(200) });
export const twoFactorSetupSchema = z.object({ otpauthUri: z.string().max(500), secret: z.string().max(80), qr: z.string().max(20_000).refine((v) => v === "" || v.startsWith("data:image/svg+xml;base64,")) });
export const recoveryCodesSchema = z.object({ recoveryCodes: z.array(z.string().max(20)).min(1).max(12) });
export const passkeyAddedSchema = z.object({ id: z.number().int() });

/** What the browser may send. Passwords are checked for presence and length only here; the API applies the rules. */
const locale = z.enum(["en", "ar"]);
export const passwordBody = z.object({ locale, currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) }).strict();
export const localeOnly = z.object({ locale }).strict();
export const renameBody = z.object({ locale, name: z.string().trim().min(1).max(60) }).strict();
export const addPasskeyBody = z
  .object({ locale, challengeId: z.string().min(1).max(200), credential: z.record(z.string(), z.unknown()), name: z.string().trim().min(1).max(60).optional() })
  .strict();
export const kycBody = z.object({ locale, successUrl: z.string().max(300).optional(), failedUrl: z.string().max(300).optional(), pendingUrl: z.string().max(300).optional() }).strict();
export const codeBody = z.object({ locale, code: z.string().regex(/^\d{6}$/) }).strict();
