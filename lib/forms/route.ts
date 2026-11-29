import "server-only";
import type { z } from "zod";
import { guardedJson } from "@/lib/auth/guard";
import { reply } from "@/lib/auth/route";
import { apiCall, visitorFor } from "@/lib/auth/upstream";
import { FORM_BODY_LIMIT, FORM_FIELDS, formSchema, type FormField } from "./schemas";

const known = (names: unknown): FormField[] =>
  Array.isArray(names) ? FORM_FIELDS.filter((f) => names.includes(f)) : [];

/**
 * A public form POST: same-origin check, JSON body, strict schema, then the backend's /v3 endpoint with the visitor's
 * IP and browser. The browser gets the envelope with nothing the backend wrote: no message text (the page has its own
 * copy), only which fields failed, the Turnstile key when asked, and Retry-After when limited.
 *
 * The decoy field is answered here with the same success a real send gets, so a bot never reaches the backend at all
 * (the backend does the same for a direct call).
 */
export async function proxyForm(request: Request, path: "/contact" | "/bulk" | "/documentation-request"): Promise<Response> {
  const guarded = await guardedJson(request, FORM_BODY_LIMIT);
  if ("response" in guarded) return guarded.response;

  const parsed = formSchema.safeParse(guarded.json);
  if (!parsed.success) {
    const bad = parsed.error.issues.map((i: z.core.$ZodIssue) => i.path[0]);
    return reply({ ok: false, code: 0, message: null, data: { fields: known(bad) } }, 422);
  }
  const { locale, website, turnstile_token, ...fields } = parsed.data;
  if (website) return reply({ ok: true, code: 0, message: null, data: {} });

  const up = await apiCall(path, {
    locale,
    body: { ...fields, ...(turnstile_token ? { turnstile_token } : {}) },
    visitor: await visitorFor(request.headers),
  });
  if (up.ok) return reply({ ok: true, code: 0, message: null, data: {} });

  if (up.status === 428 && typeof up.data.site_key === "string") {
    return reply({ ok: false, code: up.code, message: null, data: { turnstile_required: true, site_key: up.data.site_key } }, 428);
  }
  if (up.status === 422) return reply({ ok: false, code: up.code, message: null, data: { fields: known(up.data.fields) } }, 422);
  if (up.status === 429) {
    return reply(
      { ok: false, code: up.code, message: null, data: up.retryAfter ? { retryAfter: up.retryAfter } : {} },
      429,
      up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined,
    );
  }
  // anything else is not the visitor's doing: no detail, one status
  return reply({ ok: false, code: 0, message: null, data: {} }, 502);
}
