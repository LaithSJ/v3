import "server-only";
import { clientIp } from "@/lib/api/country";
import { countryOf } from "@/lib/api/visitor-country";
import type { Locale } from "@/i18n/config";

/**
 * Calls the backend's /v3/auth/* endpoints. Only this server can: the service key never leaves it,
 * and the visitor's IP and browser are forwarded so the backend's rate limits and fraud checks see
 * the real visitor instead of this server (the backend trusts those headers only with the key).
 */

export type Visitor = { ip?: string; ua?: string; country?: string };

export type Upstream = {
  status: number;
  ok: boolean;
  message: string | null;
  code: number;
  data: Record<string, unknown>;
  retryAfter: number | null;
};

/**
 * Who is calling, for the backend's rate limits, fraud checks and country rules: the visitor's address (see clientIp: only
 * the hop our own proxy added is believed), their browser, and their country as the API worked it out from that address
 * ("" = none the backend has a rule for). Missing address: nothing is forwarded and the backend sees this server's own.
 */
export async function visitorFor(headers: Headers): Promise<Visitor> {
  const ua = headers.get("user-agent")?.trim();
  return { ip: clientIp(headers), ua: ua ? ua.slice(0, 400) : undefined, country: await countryOf(headers) };
}

function config() {
  const base = process.env.API_BASE_URL;
  const key = process.env.WEBSITE_SERVICE_SECRET;
  if (!base || !key) throw new Error("API_BASE_URL and WEBSITE_SERVICE_SECRET must be set (server environment).");
  return { base: base.replace(/\/$/, ""), key };
}

type CallOptions = {
  locale: Locale;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** A multipart body (a receipt picture). Used instead of `body`; the content type, with its boundary, is set by fetch. */
  form?: FormData;
  token?: string;
  visitor?: Visitor;
  timeoutMs?: number;
  /** Extra request headers (an `Idempotency-Key`). */
  headers?: Record<string, string>;
};

/** `/v3/auth/*`. */
export function authCall(path: string, opts: CallOptions): Promise<Upstream> {
  return apiCall(`/auth${path}`, opts);
}

/** Any `/v3` path (`/cart`, `/pay/methods`, ...). Never throws: a network failure, timeout or non-JSON answer becomes a 502 the caller can show. */
export async function apiCall(path: string, opts: CallOptions): Promise<Upstream> {
  const { base, key } = config();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": opts.locale,
    "X-Website-Service-Key": key,
  };
  if (opts.body !== undefined && !opts.form) headers["Content-Type"] = "application/json";
  // Always present: the visitor's JWT when signed in, empty when not.
  headers.Authorization = opts.token ? `Bearer ${opts.token}` : "";
  if (opts.headers) Object.assign(headers, opts.headers);
  if (opts.visitor?.country !== undefined) headers["X-Website-Client-Country"] = opts.visitor.country || "ZZ";
  if (opts.visitor?.ip) headers["X-Website-Client-Ip"] = opts.visitor.ip;
  if (opts.visitor?.ua) headers["X-Website-Client-Ua"] = opts.visitor.ua;

  try {
    const res = await fetch(`${base}${path}`, {
      method: opts.method ?? "POST",
      headers,
      body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
      cache: "no-store",
      redirect: "error",
    });
    const raw: unknown = await res.json().catch(() => null);
    const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    // our envelope { ok, code, message, data }; rate-limit and framework answers use { error | message }
    const text = typeof body.message === "string" ? body.message : typeof body.error === "string" ? body.error : null;
    const retry = Number(res.headers.get("retry-after"));
    return {
      status: res.status,
      ok: res.ok,
      message: text,
      code: typeof body.code === "number" ? body.code : 0,
      data: body.data && typeof body.data === "object" && !Array.isArray(body.data) ? (body.data as Record<string, unknown>) : {},
      retryAfter: Number.isFinite(retry) && retry > 0 ? Math.min(retry, 3600) : null,
    };
  } catch {
    return { status: 502, ok: false, message: null, code: 0, data: {}, retryAfter: null };
  }
}

/**
 * A binary answer (a ticket attachment) from a signed-in /v3 GET. Returns the bytes only for a 200 whose content type is the one the
 * caller expects; anything else is a plain status. The service key and the token stay on this server.
 */
export async function apiDownload(path: string, opts: { locale: Locale; token: string; visitor?: Visitor; accept: string; maxBytes: number }): Promise<{ status: number; bytes?: ArrayBuffer }> {
  const { base, key } = config();
  const headers: Record<string, string> = { Accept: "*/*", "Accept-Language": opts.locale, "X-Website-Service-Key": key, Authorization: `Bearer ${opts.token}` };
  if (opts.visitor?.ip) headers["X-Website-Client-Ip"] = opts.visitor.ip;
  if (opts.visitor?.ua) headers["X-Website-Client-Ua"] = opts.visitor.ua;
  try {
    const res = await fetch(`${base}${path}`, { method: "GET", headers, signal: AbortSignal.timeout(30_000), cache: "no-store", redirect: "error" });
    if (res.status !== 200) return { status: res.status };
    if ((res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() !== opts.accept) return { status: 502 };
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > 0 && bytes.byteLength <= opts.maxBytes ? { status: 200, bytes } : { status: 502 };
  } catch {
    return { status: 502 };
  }
}
