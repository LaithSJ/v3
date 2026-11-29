import "server-only";
import { guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { isLocale } from "@/i18n/config";
import { quoteSchema, placeSchema, rangePlacedSchema } from "./schemas";

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

/**
 * POST /api/ranges. Same-origin, JSON only, signed in. The browser names a product, an amount in the product's own currency, how it
 * pays and a one-time key for this attempt; no price is accepted (the API prices the amount and charges that). The key makes a
 * double click or a retry after a lost answer replay the first order. A refusal returns only field names, the Turnstile handshake,
 * the wait time, the new-account cooldown hours and a numeric code, never the API's text.
 */
export async function handlePlace(request: Request): Promise<Response> {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded.response;
  const token = await readSessionToken();
  if (!token) return fail(401);

  const parsed = placeSchema.safeParse(guarded.json);
  if (!parsed.success) return fail(422, { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), "invalid"])) });
  const { locale, turnstile_token, ...rest } = parsed.data;

  const up = await apiCall("/ranges", {
    method: "POST",
    locale,
    body: { ...rest, ...(turnstile_token ? { turnstile_token } : {}) },
    token,
    visitor: await visitorFor(request.headers),
    timeoutMs: 60_000, // the wallet charge and, for Binance, a live check with Binance
  });

  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return fail(401);
  }
  if (!up.ok) {
    const safe: Record<string, unknown> = {};
    if (up.data.turnstile_required === true && typeof up.data.site_key === "string") {
      safe.turnstile_required = true;
      safe.site_key = up.data.site_key;
    }
    const f = up.data.fields;
    if (f && typeof f === "object" && !Array.isArray(f)) safe.fields = Object.fromEntries(Object.keys(f).slice(0, 10).map((k) => [k.slice(0, 40), "invalid"]));
    if (typeof up.data.cooldown_hours === "number") safe.cooldownHours = Math.min(up.data.cooldown_hours, 9999);
    if (typeof up.data.min === "number" && typeof up.data.max === "number") {
      safe.min = up.data.min;
      safe.max = up.data.max;
    }
    if (up.retryAfter) safe.retryAfter = up.retryAfter;
    const clientError = up.status >= 400 && up.status < 500;
    return reply({ ok: false, code: up.code, message: null, data: safe }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
  }
  const out = rangePlacedSchema.safeParse(up.data);
  if (!out.success) return fail(502);
  return reply({ ok: true, code: 0, message: null, data: out.data }, 200);
}

/**
 * GET /api/ranges/quote?slug=&amount=&locale=: the exact price of one amount for the live total. Public (the price list of a signed-in
 * customer is applied when there is a session). Only a slug and a plain decimal are forwarded.
 */
export async function handleQuote(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const slug = q.get("slug") ?? "";
  const amount = q.get("amount") ?? "";
  const l = q.get("locale");
  if (!/^[a-z0-9-]{1,160}$/.test(slug) || !/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return fail(422);
  const up = await apiCall(`/ranges/${slug}/quote?amount=${encodeURIComponent(amount)}`, {
    method: "GET",
    locale: isLocale(l) ? l : "en",
    token: (await readSessionToken()) ?? "",
    visitor: await visitorFor(request.headers),
    timeoutMs: 8_000,
  });
  if (!up.ok) {
    const out: Record<string, unknown> = {};
    if (typeof up.data.min === "number" && typeof up.data.max === "number") {
      out.min = up.data.min;
      out.max = up.data.max;
    }
    return reply({ ok: false, code: up.code, message: null, data: out }, up.status >= 400 && up.status < 500 ? up.status : 502);
  }
  const parsed = quoteSchema.safeParse(up.data);
  return parsed.success ? reply({ ok: true, code: 0, message: null, data: parsed.data }) : fail(502);
}
