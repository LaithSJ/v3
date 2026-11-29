import "server-only";
import type { z } from "zod";
import { guardedJson } from "./guard";
import { authCall, visitorFor, type Upstream } from "./upstream";
import { writeSession } from "./session";
import { clearChallenge, writeChallenge } from "./challenge";
import type { Locale } from "@/i18n/config";

const NO_STORE = { "Cache-Control": "no-store" };
/** The only `data` keys the browser ever receives from the backend. Tokens and anything else are dropped. */
const SAFE_DATA = ["turnstile_required", "site_key", "rules", "verified", "requires_2fa", "sent", "resetAt"] as const;

export type AuthBody = { ok: boolean; code: number; message: string | null; data: Record<string, unknown> };

export function reply(body: AuthBody, status = 200, extra?: HeadersInit): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...extra } });
}

/** Passes a backend answer to the browser: status kept for 4xx, a generic 502 for anything else that failed. */
export function forward(up: Upstream, data: Record<string, unknown> = {}): Response {
  if (up.ok) return reply({ ok: true, code: 0, message: null, data }, 200);
  const safe: Record<string, unknown> = {};
  for (const key of SAFE_DATA) if (key in up.data) safe[key] = up.data[key];
  if (up.retryAfter) safe.retryAfter = up.retryAfter;
  const clientError = up.status >= 400 && up.status < 500;
  return reply(
    // texts are the backend's own user-facing ones (localised); a server failure shows none
    { ok: false, code: up.code, message: clientError ? up.message : null, data: safe },
    clientError ? up.status : 502,
    up.retryAfter ? { "Retry-After": String(up.retryAfter) } : undefined,
  );
}

/**
 * The shared shape of a public auth POST: same-origin check, JSON body, schema, forward to the
 * backend with the visitor's IP and browser. `onOk` handles a successful answer itself (login sets
 * the session cookie there); return nothing to use the plain forward.
 */
export async function proxyPost<S extends z.ZodType<{ locale: Locale }>>(
  request: Request,
  schema: S,
  path: string,
  onOk?: (up: Upstream, input: z.infer<S>) => Promise<Response | void>,
): Promise<Response> {
  const guarded = await guardedJson(request);
  if ("response" in guarded) return guarded.response;
  const parsed = schema.safeParse(guarded.json);
  if (!parsed.success) return reply({ ok: false, code: 0, message: null, data: {} }, 422);

  const { locale, ...body } = parsed.data as { locale: Locale } & Record<string, unknown>;
  const up = await authCall(path, { locale, body, visitor: await visitorFor(request.headers) });
  // A correct password (or Google proof) that still needs a second step: no session. The one-use id stays in an httpOnly cookie,
  // the browser only learns which step comes next.
  const step = up.data.twoFactor;
  if (up.status === 428 && (step === "required" || step === "enrol") && typeof up.data.challenge === "string") {
    await writeChallenge(up.data.challenge, Number(up.data.expiresIn) || 300);
    return reply({ ok: false, code: up.code, message: null, data: { twoFactor: step } }, 428);
  }
  if (up.ok && onOk) {
    const custom = await onOk(up, parsed.data);
    if (custom) return custom;
  }
  return forward(up);
}

/**
 * A successful sign-in answer (password, Google or passkey): the backend's JWT goes into the httpOnly
 * session cookie here and is never sent on; the browser gets the minimal user only.
 */
export async function startSession(up: Upstream, extra: Record<string, unknown> = {}): Promise<Response> {
  const token = typeof up.data.token === "string" ? up.data.token : null;
  const user = up.data.user as { id?: number; name?: string; email?: string; balance?: number } | undefined;
  if (!token || !user?.id) return reply({ ok: false, code: 0, message: null, data: {} }, 502);
  await writeSession(token, Number(up.data.expiresIn) || 0);
  await clearChallenge(); // a finished sign-in leaves no second-step id behind
  return reply({ ok: true, code: 0, message: null, data: { ...extra, user: { id: user.id, name: user.name ?? "", email: user.email ?? "", balance: user.balance ?? 0 } } });
}
