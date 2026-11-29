import "server-only";
import type { z } from "zod";
import { guardOrigin } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, apiDownload, visitorFor, type Upstream } from "@/lib/auth/upstream";
import { callSignedIn, localeOf } from "@/lib/checkout/route";
import { isLocale, type Locale } from "@/i18n/config";
import { CATEGORIES, FILE_TYPES, MAX_BODY, MAX_FILES, MAX_FILE_BYTES, MAX_SUBJECT, ORDER_CATEGORIES, REF, STATUSES, codesSchema, listSchema, ordersSchema, ticketAnswerSchema } from "./schemas";

/** Whole request cap for a message with pictures: three 5 MB files plus form overhead. */
const MAX_UPLOAD = MAX_FILES * MAX_FILE_BYTES + 128 * 1024;
const KEY = /^[A-Za-z0-9_-]{8,80}$/;

const fail = (status: number, data: Record<string, unknown> = {}) => reply({ ok: false, code: 0, message: null, data }, status);

/** First bytes of the picture really are PNG, JPEG or WebP (the API checks again and re-encodes; this stops junk before it is forwarded). */
export function sniff(b: Uint8Array): (typeof FILE_TYPES)[number] | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export function listHandler(request: Request) {
  const sp = new URL(request.url).searchParams;
  const qs = new URLSearchParams();
  const status = sp.get("status");
  if (status && (STATUSES as readonly string[]).includes(status)) qs.set("status", status);
  const q = (sp.get("q") ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60);
  if (q) qs.set("q", q);
  const page = Number(sp.get("page"));
  if (Number.isInteger(page) && page >= 1 && page <= 1000) qs.set("page", String(page));
  return callSignedIn(request, { method: "GET", path: `/support/tickets${qs.size ? `?${qs}` : ""}`, out: listSchema, locale: localeOf(request) });
}

export function showHandler(request: Request, ref: string) {
  if (!REF.test(ref)) return fail(404);
  return callSignedIn(request, { method: "GET", path: `/support/tickets/${ref}`, out: ticketAnswerSchema, locale: localeOf(request) });
}

export function ordersHandler(request: Request) {
  return callSignedIn(request, { method: "GET", path: "/support/orders", out: ordersSchema, locale: localeOf(request) });
}

export function codesHandler(request: Request, id: string) {
  if (!/^[1-9][0-9]{0,15}$/.test(id)) return fail(404);
  return callSignedIn(request, { method: "GET", path: `/support/orders/${id}/codes`, out: codesSchema, locale: localeOf(request) });
}

/** Reads and re-builds the multipart form: only the listed text fields and the pictures that really are pictures, under fresh names. */
async function readForm(request: Request, fields: string[]): Promise<{ locale: Locale; form: FormData; errors: Record<string, string> } | Response> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) return fail(415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD) return fail(413);
  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return fail(400);
  }
  const l = incoming.get("locale");
  const locale: Locale = typeof l === "string" && isLocale(l) ? l : "en";
  const form = new FormData();
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = incoming.get(f);
    if (typeof v === "string" && v.length <= MAX_BODY * 2) form.set(f, v);
  }
  const files = incoming.getAll("attachments");
  if (files.length > MAX_FILES) errors.attachments = "too_many";
  else {
    for (const f of files) {
      if (!(f instanceof File) || f.size < 1 || f.size > MAX_FILE_BYTES) {
        errors.attachments = "invalid";
        break;
      }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniff(bytes);
      if (!type) {
        errors.attachments = "type";
        break;
      }
      form.append("attachments[]", new File([bytes as BlobPart], `attachment.${EXT[type]}`, { type }));
    }
  }
  const ts = incoming.get("turnstile_token");
  if (typeof ts === "string" && ts.length > 0 && ts.length <= 4096) form.set("turnstile_token", ts);
  return { locale, form, errors };
}

/** What a refused write may tell the browser: numeric code, field names, the Turnstile handshake and the wait. Never the API's text. */
function refusal(up: Upstream): Response {
  const safe: Record<string, unknown> = {};
  if (up.data.turnstile_required === true && typeof up.data.site_key === "string") {
    safe.turnstile_required = true;
    safe.site_key = up.data.site_key;
  }
  const f = up.data.fields;
  if (f && typeof f === "object" && !Array.isArray(f)) {
    safe.fields = Object.fromEntries(Object.entries(f).slice(0, 8).map(([k, v]) => [k.slice(0, 40), typeof v === "string" && /^[a-z_]{1,20}$/.test(v) ? v : "invalid"]));
  }
  if (up.data.cooldown_hours !== undefined) safe.cooldownHours = Number(up.data.cooldown_hours) || 0;
  if (up.retryAfter) safe.retryAfter = up.retryAfter;
  const clientError = up.status >= 400 && up.status < 500;
  return reply({ ok: false, code: up.code, message: null, data: safe }, clientError ? up.status : 502, up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined);
}

async function write(request: Request, path: string, form: FormData, locale: Locale, key: string | null, out: z.ZodType, status: number): Promise<Response> {
  const token = await readSessionToken();
  if (!token) return fail(401);
  const up = await apiCall(path, { method: "POST", locale, form, token, visitor: await visitorFor(request.headers), timeoutMs: 60_000, headers: key ? { "Idempotency-Key": key } : undefined });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return fail(401);
  }
  if (!up.ok) return refusal(up);
  const parsed = out.safeParse(up.data);
  if (!parsed.success) return fail(502);
  return reply({ ok: true, code: 0, message: null, data: parsed.data as Record<string, unknown> }, up.data.duplicate === true ? 200 : status);
}

const keyOf = (request: Request) => {
  const k = request.headers.get("idempotency-key");
  return k && KEY.test(k) ? k : null;
};

/** POST /api/support/tickets: open a ticket. Rebuilt from scratch; the API decides everything else. */
export async function createHandler(request: Request): Promise<Response> {
  const refused = guardOrigin(request);
  if (refused) return refused;
  const read = await readForm(request, ["category", "subject", "description", "orderId", "codeId"]);
  if (read instanceof Response) return read;
  const { locale, form, errors } = read;
  const category = form.get("category");
  if (typeof category !== "string" || !(CATEGORIES as readonly string[]).includes(category)) errors.category = "invalid";
  const description = String(form.get("description") ?? "").trim();
  if (description.length < 1 || description.length > MAX_BODY) errors.description = "invalid";
  const subject = String(form.get("subject") ?? "").trim();
  if (subject.length > MAX_SUBJECT) errors.subject = "invalid";
  if (!subject) form.delete("subject");
  for (const f of ["orderId", "codeId"]) {
    const v = form.get(f);
    if (v !== null && !/^[1-9][0-9]{0,15}$/.test(String(v))) errors[f] = "invalid";
  }
  if (typeof category === "string" && (ORDER_CATEGORIES as readonly string[]).includes(category) && !form.get("orderId")) errors.orderId = "required";
  if (Object.keys(errors).length) return fail(422, { fields: errors });
  return write(request, "/support/tickets", form, locale, keyOf(request), ticketAnswerSchema, 201);
}

/** POST /api/support/tickets/{ref}/reply */
export async function replyHandler(request: Request, ref: string): Promise<Response> {
  const refused = guardOrigin(request);
  if (refused) return refused;
  if (!REF.test(ref)) return fail(404);
  const read = await readForm(request, ["body"]);
  if (read instanceof Response) return read;
  const { locale, form, errors } = read;
  const body = String(form.get("body") ?? "").trim();
  if (body.length < 1 || body.length > MAX_BODY) errors.body = "invalid";
  if (Object.keys(errors).length) return fail(422, { fields: errors });
  return write(request, `/support/tickets/${ref}/reply`, form, locale, keyOf(request), ticketAnswerSchema, 200);
}

/** GET /api/support/tickets/{ref}/attachments/{id}: streamed as a download, never inline. */
export async function attachmentHandler(request: Request, ref: string, id: string): Promise<Response> {
  if (!REF.test(ref) || !/^[1-9][0-9]{0,15}$/.test(id)) return fail(404);
  const token = await readSessionToken();
  if (!token) return fail(401);
  const up = await apiDownload(`/support/tickets/${ref}/attachments/${id}`, { locale: localeOf(request), token, visitor: await visitorFor(request.headers), accept: "image/webp", maxBytes: 8 * 1024 * 1024 });
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return fail(401);
  }
  if (up.status !== 200 || !up.bytes) return fail(up.status === 404 ? 404 : 502);
  return new Response(up.bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Disposition": `attachment; filename="attachment-${id}.webp"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

