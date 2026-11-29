import "server-only";
import { guardOrigin, guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { isLocale, type Locale } from "@/i18n/config";
import { AMOUNT, MOBILE, PROOF_MAX_BYTES, PROOF_TYPES, binanceSchema, fundedSchema } from "./schemas";

/** Whole request cap for a receipt upload: the 5 MB picture plus form overhead. */
const MAX_UPLOAD = PROOF_MAX_BYTES + 64 * 1024;

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

/** First bytes of the picture really are JPEG, PNG or WebP (the API checks again; this stops junk before it is forwarded). */
function sniff(b: Uint8Array): (typeof PROOF_TYPES)[number] | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/**
 * POST /api/wallet/fund/{instapay|vodafone-cash|binance}. Same-origin only. The browser names an amount in USD, a phone number
 * (or two Binance ids) and, for the manual methods, a receipt picture; nothing else is forwarded, and the converted amount and rate
 * are the API's own. The API answers with what to show; only the field names it refused, the Turnstile handshake and Retry-After
 * come back on a refusal (never its text, which is English only).
 */
export async function handleFund(request: Request, method: string): Promise<Response> {
  if (method !== "instapay" && method !== "vodafone-cash" && method !== "binance") return fail(404);
  const refused = guardOrigin(request);
  if (refused) return refused;
  const token = await readSessionToken();
  if (!token) return fail(401);

  let locale: Locale;
  let body: unknown;
  let form: FormData | undefined;

  if (method === "binance") {
    const guarded = await guardedJson(request);
    if ("response" in guarded) return guarded.response;
    const parsed = binanceSchema.safeParse(guarded.json);
    if (!parsed.success) return fail(422, { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "form"), "invalid"])) });
    const { locale: l, turnstile_token, ...rest } = parsed.data;
    locale = l;
    body = { ...rest, ...(turnstile_token ? { turnstile_token } : {}) };
  } else {
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) return fail(415);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD) return fail(413);
    let incoming: FormData;
    try {
      incoming = await request.formData();
    } catch {
      return fail(400);
    }
    const l = incoming.get("locale");
    locale = typeof l === "string" && isLocale(l) ? l : "en";
    const amount = incoming.get("amount");
    const mobile = incoming.get("mobile_number");
    const proof = incoming.get("proof");
    const fields: Record<string, string> = {};
    if (typeof amount !== "string" || !AMOUNT.test(amount.trim())) fields.amount = "invalid";
    if (typeof mobile !== "string" || !MOBILE.test(mobile.trim())) fields.mobile_number = "invalid";
    let bytes: Uint8Array | null = null;
    let type: (typeof PROOF_TYPES)[number] | null = null;
    if (!(proof instanceof File) || proof.size < 1 || proof.size > PROOF_MAX_BYTES) fields.proof = "invalid";
    else {
      bytes = new Uint8Array(await proof.arrayBuffer());
      type = sniff(bytes);
      if (!type) fields.proof = "invalid";
    }
    if (Object.keys(fields).length || !bytes || !type) return fail(422, { fields });

    // rebuilt from scratch: only these fields, a fresh file name (never the browser's)
    form = new FormData();
    form.set("amount", (amount as string).trim());
    form.set("mobile_number", (mobile as string).trim());
    form.set("proof", new File([bytes as BlobPart], `receipt.${EXT[type]}`, { type }));
    const ts = incoming.get("turnstile_token");
    if (typeof ts === "string" && ts.length > 0 && ts.length <= 4096) form.set("turnstile_token", ts);
  }

  const up = await apiCall(`/wallet/fund/${method}`, { method: "POST", locale, body, form, token, visitor: await visitorFor(request.headers), timeoutMs: 60_000 });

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
    if (f && typeof f === "object" && !Array.isArray(f)) safe.fields = Object.fromEntries(Object.keys(f).slice(0, 8).map((k) => [k.slice(0, 40), "invalid"]));
    if (up.retryAfter) safe.retryAfter = up.retryAfter;
    const clientError = up.status >= 400 && up.status < 500;
    return reply({ ok: false, code: up.code, message: null, data: safe }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
  }
  const parsed = fundedSchema.safeParse(up.data);
  if (!parsed.success) return fail(502);
  return reply({ ok: true, code: 0, message: null, data: parsed.data }, 200);
}
