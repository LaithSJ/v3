import "server-only";
import type { z } from "zod";
import { guardOrigin, guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken, writeSession } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { isLocale } from "@/i18n/config";
import { codeBody, recoveryCodesSchema, twoFactorSetupSchema, addPasskeyBody, freshSessionSchema, kycBody, kycSchema, localeOnly, optionsSchema, passkeyAddedSchema, passwordBody, renameBody } from "./schemas";

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

type Call = { method: "POST" | "PATCH" | "DELETE"; path: string; schema?: z.ZodType<{ locale: "en" | "ar" }> };

/**
 * One signed-in security action for the browser: same-origin check, a strict JSON body, forwarded with the customer's session. A refusal
 * returns only a numeric code, the field name, rule codes and the wait time, never the API's text. A success returns what `out` allows;
 * `session` answers also replace the session cookie (the API signed every other device out and issued a fresh session for this one), and
 * the new token is never sent to the browser.
 */
async function act<O extends z.ZodType>(request: Request, c: Call, out: O | null, opts: { session?: boolean } = {}): Promise<Response> {
  let locale: "en" | "ar" = "en";
  let body: unknown;
  if (c.schema) {
    const g = await guardedJson(request, 24 * 1024);
    if ("response" in g) return g.response;
    const p = c.schema.safeParse(g.json);
    if (!p.success) return fail(422, { fields: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0] ?? "form"), "invalid"])) });
    const { locale: l, ...rest } = p.data as { locale: "en" | "ar" } & Record<string, unknown>;
    locale = l;
    body = rest;
  } else {
    const refused = guardOrigin(request);
    if (refused) return refused;
    const l = new URL(request.url).searchParams.get("locale");
    locale = isLocale(l) ? l : "en";
  }
  const token = await readSessionToken();
  if (!token) return fail(401);

  const up = await apiCall(c.path, { method: c.method, locale, body, token, visitor: await visitorFor(request.headers), timeoutMs: 30_000 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return fail(401);
  }
  if (!up.ok) {
    const safe: Record<string, unknown> = {};
    if (typeof up.data.field === "string") safe.field = up.data.field.slice(0, 30);
    if (Array.isArray(up.data.rules)) safe.rules = up.data.rules.filter((r) => typeof r === "string").slice(0, 8).map((r) => String(r).slice(0, 30));
    if (up.retryAfter) safe.retryAfter = up.retryAfter;
    const clientError = up.status >= 400 && up.status < 500;
    return reply({ ok: false, code: up.code, message: null, data: safe }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
  }
  if (!out) return reply({ ok: true, code: 0, message: null, data: {} });
  const parsed = out.safeParse(up.data);
  if (!parsed.success) return fail(502);
  if (opts.session) {
    const s = freshSessionSchema.parse(parsed.data);
    await writeSession(s.token, s.expiresIn);
    return reply({ ok: true, code: 0, message: null, data: {} });
  }
  return reply({ ok: true, code: 0, message: null, data: parsed.data as Record<string, unknown> });
}

export const changePassword = (r: Request) => act(r, { method: "POST", path: "/security/password", schema: passwordBody }, freshSessionSchema, { session: true });
export const revokeSessions = (r: Request) => act(r, { method: "POST", path: "/security/sessions/revoke", schema: localeOnly }, freshSessionSchema, { session: true });
export const passkeyOptions = (r: Request) => act(r, { method: "POST", path: "/security/passkeys/options", schema: localeOnly }, optionsSchema);
export const passkeyAdd = (r: Request) => act(r, { method: "POST", path: "/security/passkeys", schema: addPasskeyBody }, passkeyAddedSchema);
export const passkeyRename = (r: Request, id: string) =>
  /^\d{1,10}$/.test(id) ? act(r, { method: "PATCH", path: `/security/passkeys/${id}`, schema: renameBody }, null) : Promise.resolve(fail(404));
export const passkeyRemove = (r: Request, id: string) => (/^\d{1,10}$/.test(id) ? act(r, { method: "DELETE", path: `/security/passkeys/${id}` }, null) : Promise.resolve(fail(404)));
/** Sign one other device out (the API refuses this device and anyone else's). */
export const sessionRemove = (r: Request, id: string) => (/^\d{1,10}$/.test(id) ? act(r, { method: "DELETE", path: `/security/sessions/${id}` }, null) : Promise.resolve(fail(404)));
export const startIdentity = (r: Request) => act(r, { method: "POST", path: "/security/kyc", schema: kycBody }, kycSchema);

/** Authenticator app for the signed-in customer: show the secret to scan, confirm the first code (recovery codes come back once), renew recovery codes with a fresh code. There is no "turn off". */
export const twoFactorSetup = (r: Request) => act(r, { method: "POST", path: "/security/2fa/setup", schema: localeOnly }, twoFactorSetupSchema);
export const twoFactorConfirm = (r: Request) => act(r, { method: "POST", path: "/security/2fa/confirm", schema: codeBody }, recoveryCodesSchema);
export const twoFactorRecovery = (r: Request) => act(r, { method: "POST", path: "/security/2fa/recovery", schema: codeBody }, recoveryCodesSchema);
