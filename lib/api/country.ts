import "server-only";
import { isIP } from "node:net";

/**
 * Who the visitor really is, as far as this server can prove.
 *
 * The visitor's address: this site sits behind ONE reverse proxy (Apache), which appends the address it saw to
 * X-Forwarded-For. Whatever the browser put in that header comes first, so only the LAST hop can be trusted; with
 * more proxies in front, set CLIENT_IP_TRUSTED_HOPS (hops counted from the right). Behind Cloudflare, set
 * CLIENT_IP_HEADER=cf-connecting-ip (a single value). A header nobody in front of the app overwrites is forgeable:
 * do not point CLIENT_IP_HEADER at one.
 */
export function clientIp(headers: Headers): string | undefined {
  const name = (process.env.CLIENT_IP_HEADER || "x-forwarded-for").toLowerCase();
  const hops = Math.max(1, Number(process.env.CLIENT_IP_TRUSTED_HOPS) || 1);
  const parts = (headers.get(name) ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  const ip = parts[parts.length - hops];
  return ip && isIP(ip) ? ip : undefined;
}

/**
 * Countries the backend has a rule for. Only these are told apart (the cached catalogue data is split by as few variants as
 * possible); every other country is "". Add a code here when the API's website.uae_rule grows another country.
 */
const RULED = new Set(["AE"]);
export const ruledCountry = (code: string | null | undefined): string => {
  const c = (code ?? "").trim().toUpperCase();
  return RULED.has(c) ? c : "";
};

/** A country the edge (Cloudflare's CF-IPCountry) reports. Only believed when TRUST_EDGE_COUNTRY=true: without an edge that sets it, the browser can send anything. */
export const edgeCountry = (headers: Headers): string | null =>
  process.env.TRUST_EDGE_COUNTRY === "true" ? ruledCountry(headers.get("cf-ipcountry")) : null;
