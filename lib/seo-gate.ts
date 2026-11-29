/**
 * Real 404 status codes. With Cache Components a page's own notFound() runs AFTER the static shell has gone out with 200
 * (see node_modules/next/dist/docs/01-app/02-guides/streaming.md, "Status codes"), which search engines read as a soft 404.
 * The proxy runs before rendering, so it decides here: does this address belong to a page that exists?
 *
 * Deliberately conservative: only a clear "no" turns into a 404. A route we don't know about, an API that is slow, down or
 * answers anything but 404 all pass through to the page, which then does its own (soft-404-with-noindex) handling. A real page can
 * never be turned into a 404 by an outage.
 *
 * No "server-only" and no app imports besides plain data, so the proxy and a plain Node test can both load it.
 */
import { SITE_PAGES } from "@/lib/site-pages";

/** First path segments (after /en or /ar) that have a page. Anything else is a 404. */
const TOP = new Set(["shop", "card", "direct", "range", "site", "contact-us", "login", "register", "checkout", "order", "account", "favorites", "forgot-password"]);
/** Pages under /account (the proxy sends signed-out visitors to the home page before this matters). */
const ACCOUNT = new Set(["", "orders", "top-ups", "security", "wallet", "wallet/fund", "wallet/history", "direct-topup-orders", "support", "support/new"]);
const SITE_SLUGS = new Set<string>([...SITE_PAGES.map((p) => p.slug), "bulk", "documentation"]);

export type Check = { kind: "none" } | { kind: "missing" } | { kind: "api"; path: string };

/** What the proxy must verify for a path below the locale ("/card/x", "/shop/a/b", "" for the home page). */
export function classify(rest: string): Check {
  if (/\.[a-z0-9]+$/i.test(rest)) return { kind: "none" }; // files such as site.webmanifest
  const seg = rest.split("/").filter(Boolean).map((s) => safeDecode(s));
  if (seg.length === 0) return { kind: "none" };
  const [head, ...tail] = seg;
  if (!TOP.has(head)) return { kind: "missing" };
  switch (head) {
    case "shop":
      return tail.length === 0 ? { kind: "none" } : { kind: "api", path: `/shop/${tail.map(encodeURIComponent).join("/")}` };
    case "card":
      return tail.length === 1 ? { kind: "api", path: `/product/${encodeURIComponent(tail[0])}` } : { kind: "missing" };
    case "direct":
      if (tail.length === 0) return { kind: "none" };
      if (tail[0] === "order") return tail.length === 2 ? { kind: "none" } : { kind: "missing" };
      return tail.length === 1 ? { kind: "api", path: `/topups/${encodeURIComponent(tail[0])}` } : { kind: "missing" };
    case "range":
      if (tail.length === 0) return { kind: "none" };
      return tail.length === 1 ? { kind: "api", path: `/ranges/${encodeURIComponent(tail[0])}` } : { kind: "missing" };
    case "site":
      return tail.length === 1 && SITE_SLUGS.has(tail[0]) ? { kind: "none" } : { kind: "missing" };
    case "order":
      return tail.length === 1 && tail[0] === "pending" ? { kind: "none" } : { kind: "missing" };
    case "account":
      // /account/support/{TCK-…}: one ticket (a reference that is not the customer's own is a 404 from the page itself)
      if (tail.length === 2 && tail[0] === "support" && /^TCK-[0-9A-Z]{10,30}$/.test(tail[1])) return { kind: "none" };
      return ACCOUNT.has(tail.join("/")) ? { kind: "none" } : { kind: "missing" };
    case "checkout": // the page, and the "checking your items" step before it
      return tail.length === 0 || (tail.length === 1 && tail[0] === "review") ? { kind: "none" } : { kind: "missing" };
    default: // contact-us, login, register, favorites, forgot-password: the page itself and nothing below it
      return tail.length === 0 ? { kind: "none" } : { kind: "missing" };
  }
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const seen = new Map<string, { gone: boolean; at: number }>();
const KEEP_FOUND_MS = 5 * 60_000;
const KEEP_GONE_MS = 60_000;

/** True only when the API itself answered 404 for this resource. Anything else, including errors and timeouts, is "not known to be missing". */
export async function isGone(path: string, locale: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const hit = seen.get(path);
  if (hit && Date.now() - hit.at < (hit.gone ? KEEP_GONE_MS : KEEP_FOUND_MS)) return hit.gone;
  const base = process.env.API_BASE_URL?.replace(/\/$/, "");
  const key = process.env.WEBSITE_SERVICE_SECRET;
  if (!base || !key) return false;
  try {
    const res = await fetcher(`${base}${path}`, {
      headers: { Accept: "application/json", "Accept-Language": locale, "X-Website-Service-Key": key, Authorization: "" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    // 404 = gone; 200 = there; anything else says nothing about the page
    if (res.status !== 404 && res.status !== 200) return false;
    if (seen.size > 5000) seen.clear();
    seen.set(path, { gone: res.status === 404, at: Date.now() });
    return res.status === 404;
  } catch {
    return false;
  }
}
