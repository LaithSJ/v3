import "server-only";
import { isIP } from "node:net";
import type { Locale } from "@/i18n/config";

/**
 * Calls the backend's /v3/auth/* endpoints. Only this server can: the service key never leaves it,
 * and the visitor's IP and browser are forwarded so the backend's rate limits and fraud checks see
 * the real visitor instead of this server (the backend trusts those headers only with the key).
 */

export type Visitor = { ip?: string; ua?: string };

export type Upstream = {
  status: number;
  ok: boolean;
  message: string | null;
  code: number;
  data: Record<string, unknown>;
  retryAfter: number | null;
};

/**
 * The visitor's address, from the header our edge sets. Default is Cloudflare's CF-Connecting-IP;
 * set CLIENT_IP_HEADER (e.g. x-real-ip) for another proxy. The header is only trustworthy if the
 * origin cannot be reached except through that proxy (firewall it to Cloudflare, or have nginx
 * overwrite the header): otherwise a visitor could name any IP and dodge per-IP limits.
 * Missing or malformed: nothing is forwarded and the backend uses this server's own address.
 */
export function visitorFrom(headers: Headers): Visitor {
  const name = (process.env.CLIENT_IP_HEADER || "cf-connecting-ip").toLowerCase();
  const raw = headers.get(name)?.split(",")[0]?.trim();
  const ua = headers.get("user-agent")?.trim();
  return { ip: raw && isIP(raw) ? raw : undefined, ua: ua ? ua.slice(0, 400) : undefined };
}

function config() {
  const base = process.env.API_BASE_URL;
  const key = process.env.WEBSITE_SERVICE_SECRET;
  if (!base || !key) throw new Error("API_BASE_URL and WEBSITE_SERVICE_SECRET must be set (server environment).");
  return { base: base.replace(/\/$/, ""), key };
}

type CallOptions = { locale: Locale; method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; token?: string; visitor?: Visitor; timeoutMs?: number };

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
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.visitor?.ip) headers["X-Website-Client-Ip"] = opts.visitor.ip;
  if (opts.visitor?.ua) headers["X-Website-Client-Ua"] = opts.visitor.ua;

  try {
    const res = await fetch(`${base}${path}`, {
      method: opts.method ?? "POST",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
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
