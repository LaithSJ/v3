import "server-only";
import { z } from "zod";
import type { Locale } from "@/i18n/config";

/**
 * Server-side client for the backend's /v3 website API.
 *
 * Auth follows the scheme the API already uses for the website:
 *  - X-Website-Service-Key: shared secret (WEBSITE_SERVICE_SECRET). Proves the call comes from this
 *    server. It lives only in server env and this module is `server-only`, so it can't be bundled
 *    into browser JS.
 *  - Authorization: Bearer <JWT> for a logged-in user, sent empty for a visitor who is not signed in. The
 *    catalogue answers with that user's own prices (the API shares one cached copy per price list).
 *  - Accept-Language: en | ar, for localised names.
 */

/** The backend's response envelope (Controller::prepareResponse). */
const envelope = z.object({ code: z.number(), status: z.enum(["success", "error"]), data: z.unknown() });

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function config() {
  const base = process.env.API_BASE_URL;
  const key = process.env.WEBSITE_SERVICE_SECRET;
  if (!base || !key) {
    throw new Error("API_BASE_URL and WEBSITE_SERVICE_SECRET must be set (server environment).");
  }
  return { base: base.replace(/\/$/, ""), key };
}

type Options = {
  locale: Locale;
  method?: "GET" | "POST";
  body?: unknown;
  token?: string;
  /** The visitor's country when the backend has a rule for it (see country.ts); sent as X-Website-Client-Country. */
  country?: string;
  /** The visitor's address, for the few calls that are about the visitor (GET /visitor). Sent as X-Website-Client-Ip. */
  ip?: string;
  timeoutMs?: number;
};

export async function apiFetch<T extends z.ZodTypeAny>(path: string, schema: T, opts: Options): Promise<z.infer<T>> {
  const { base, key } = config();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": opts.locale,
    "X-Website-Service-Key": key,
  };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  // Every call carries the Authorization header: the visitor's JWT when signed in, empty when not.
  headers.Authorization = opts.token ? `Bearer ${opts.token}` : "";
  // "ZZ" = the country was worked out and it is none the backend has a rule for; no header at all = not worked out
  if (opts.country !== undefined) headers["X-Website-Client-Country"] = opts.country || "ZZ";
  if (opts.ip) headers["X-Website-Client-Ip"] = opts.ip;

  const res = await fetch(`${base}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
    cache: "no-store", // caching is decided by the callers' `use cache` scopes, not by fetch
  });

  if (!res.ok) {
    throw new ApiError(`v3 ${path} responded ${res.status}`, res.status);
  }

  const body = envelope.safeParse(await res.json());
  const data = body.success ? schema.safeParse(body.data.data) : null;
  if (!body.success || !data?.success) {
    throw new ApiError(`v3 ${path} returned an unexpected shape`, 502);
  }
  return data.data;
}
