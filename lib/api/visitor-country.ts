import "server-only";
import { z } from "zod";
import { apiFetch } from "./client";
import { clientIp, edgeCountry, ruledCountry } from "./country";

/**
 * The visitor's ruled country ("AE") or "" for everyone else, decided where it can be trusted: by the API from the visitor's
 * real IP (GET /v3/visitor), or by a trusted edge. Remembered per IP in this process so a page view costs no extra call;
 * a failed lookup counts as "not in a ruled country" for a minute (the API fails the same way).
 */
const HIT_MS = 10 * 60_000;
const MISS_MS = 60_000;
const MAX_ENTRIES = 5_000;
const memo = new Map<string, { code: string; until: number }>();
const pending = new Map<string, Promise<string>>();

export async function countryOf(headers: Headers): Promise<string> {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_FORCE_COUNTRY) return ruledCountry(process.env.DEV_FORCE_COUNTRY); // local testing only
  const edge = edgeCountry(headers);
  if (edge !== null) return edge;

  const ip = clientIp(headers);
  if (!ip) return "";
  const known = memo.get(ip);
  if (known && known.until > Date.now()) return known.code;
  const inflight = pending.get(ip);
  if (inflight) return inflight;

  const lookup = apiFetch("/visitor", z.object({ country: z.string().nullable() }), { locale: "en", ip, country: "", timeoutMs: 2_500 })
    .then((r) => ({ code: ruledCountry(r.country), ok: true }))
    .catch(() => ({ code: "", ok: false }))
    .then(({ code, ok }) => {
      if (memo.size >= MAX_ENTRIES) memo.delete(memo.keys().next().value as string);
      memo.set(ip, { code, until: Date.now() + (ok ? HIT_MS : MISS_MS) });
      return code;
    })
    .finally(() => pending.delete(ip));
  pending.set(ip, lookup);
  return lookup;
}
