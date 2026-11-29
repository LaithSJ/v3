import "server-only";
import type { z } from "zod";
import { guardOrigin, guardedJson } from "@/lib/auth/guard";
import { forward, reply } from "@/lib/auth/route";
import { clearSession, readSessionToken } from "@/lib/auth/session";
import { apiCall, visitorFor, type Upstream } from "@/lib/auth/upstream";
import { isLocale, type Locale } from "@/i18n/config";

type Options<O extends z.ZodType> = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** `/v3` path, e.g. `/cart`. */
  path: string;
  /** Validates and filters what the API answers; only this reaches the browser. */
  out: O;
  /** A request body the API understands (already validated by the caller). */
  body?: unknown;
  locale: Locale;
  timeoutMs?: number;
};

/**
 * Calls a signed-in-only /v3 endpoint for the browser: the JWT comes from the httpOnly cookie, the visitor's
 * IP and browser are forwarded, the answer is parsed through `out` (unknown keys dropped), and a session the
 * API no longer accepts is cleared. The token and the service key never reach the browser.
 */
export async function callSignedIn<O extends z.ZodType>(request: Request, o: Options<O>): Promise<Response> {
  const token = await readSessionToken();
  if (!token) return reply({ ok: false, code: 0, message: null, data: {} }, 401);

  const up: Upstream = await apiCall(o.path, { method: o.method, locale: o.locale, body: o.body, token, visitor: await visitorFor(request.headers), timeoutMs: o.timeoutMs ?? 25_000 });
  // 401: token expired/revoked; 430: e-mail not verified. (403 is a refusal like "identity check required": the session is fine.)
  if (up.status === 401 || up.status === 430) {
    await clearSession();
    return reply({ ok: false, code: up.code, message: null, data: {} }, 401);
  }
  if (!up.ok) return forward(up);

  const parsed = o.out.safeParse(up.data);
  if (!parsed.success) return reply({ ok: false, code: 0, message: null, data: {} }, 502);
  return reply({ ok: true, code: 0, message: null, data: parsed.data as Record<string, unknown> });
}

/** The locale of a GET request (`?locale=`), defaulting to English. */
export function localeOf(request: Request): Locale {
  const l = new URL(request.url).searchParams.get("locale");
  return isLocale(l) ? l : "en";
}

/** A POST/PUT with a guarded, schema-checked JSON body. Returns the parsed input or the refusal to send. */
export async function readBody<S extends z.ZodType<{ locale: Locale }>>(request: Request, schema: S): Promise<{ input: z.infer<S> } | { response: Response }> {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded;
  const parsed = schema.safeParse(guarded.json);
  if (!parsed.success) return { response: reply({ ok: false, code: 0, message: null, data: {} }, 422) };
  return { input: parsed.data };
}

export { guardOrigin };
