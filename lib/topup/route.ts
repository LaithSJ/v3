import "server-only";
import { guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { orderOnlySchema, placeSchema, placedSchema } from "./schemas";

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

/**
 * POST /api/topups. Same-origin, JSON only, signed in. The browser names a product, the account details the supplier asks for, a
 * quantity, how it pays and a one-time key for this attempt; no price is ever accepted (the API prices the product from its own
 * database and charges that). The key makes a double click or a retry after a lost answer replay the first order instead of
 * charging twice. On a refusal only the field names, the Turnstile handshake, the wait time and a numeric code come back, never
 * the API's text.
 */
export async function handlePlace(request: Request): Promise<Response> {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded.response;
  const token = await readSessionToken();
  if (!token) return fail(401);

  const parsed = placeSchema.safeParse(guarded.json);
  if (!parsed.success) return fail(422, { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), "invalid"])) });
  const { locale, turnstile_token, ...rest } = parsed.data;

  const up = await apiCall("/topups", {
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
    if (up.retryAfter) safe.retryAfter = up.retryAfter;
    const clientError = up.status >= 400 && up.status < 500;
    return reply({ ok: false, code: up.code, message: null, data: safe }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
  }
  const out = placedSchema.safeParse(up.data);
  if (!out.success) return fail(502);
  return reply({ ok: true, code: 0, message: null, data: out.data }, 200);
}

/** GET /api/topups/orders/{number}: the status of one of the signed-in customer's top-ups (polled while it is being fulfilled). */
export async function handleOrder(request: Request, number: string): Promise<Response> {
  if (!/^[A-Za-z0-9-]{4,40}$/.test(number)) return fail(404);
  return callSignedIn(request, { method: "GET", path: `/topups-orders/${number}`, out: orderOnlySchema, locale: localeOf(request), timeoutMs: 15_000 });
}
