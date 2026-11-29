import type { Locale } from "@/i18n/config";

/** Query keys the /shop page understands and forwards to GET /v3/search (others are dropped). */
export const SHOP_PARAMS = ["q", "category", "brand", "brand_country", "sub_brand", "region", "type", "price", "sale", "sort", "page"] as const;
export type ShopParams = Partial<Record<(typeof SHOP_PARAMS)[number], string>>;

/** The /shop query from Next's searchParams: known keys only, first value, trimmed, capped. */
export function normaliseShopParams(raw: Record<string, string | string[] | undefined>): ShopParams {
  const out: ShopParams = {};
  for (const key of SHOP_PARAMS) {
    const v = raw[key];
    const s = (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 100);
    if (s) out[key] = s;
  }
  if (out.page === "1") delete out.page;
  return out;
}

/** Any filter (besides the query, sort and page) applied? */
export const hasFilters = (p: ShopParams) => Boolean(p.category || p.brand || p.brand_country || p.sub_brand || p.region || p.type || p.price || p.sale);

/**
 * A catalogue tree page (/shop/{category}/{brand}/...): its path and the filters its URL fixes.
 * While those stay as they are, links keep to that page and add only the other filters.
 */
export type ShopBase = {
  path: string;
  locked: ShopParams;
  /** Region code -> the level page that is that region (a brand's country page), so the Region filter navigates by level instead of adding ?region=. */
  regionLinks?: Record<string, string>;
  /** Brand slug -> the brand's level page, on a category page: picking a brand there goes to that page (a ?brand= filter would be ignored). */
  brandLinks?: Record<string, string>;
};

/**
 * /shop URL for these params with `changes` applied (undefined/"" removes a key). Changing
 * anything but the page goes back to page 1. Keys keep a fixed order so URLs are stable.
 * With a `base`, the link stays on that tree page unless a locked filter changes.
 */
export function shopHref(locale: Locale, params: ShopParams, changes: ShopParams = {}, base?: ShopBase): string {
  const next: ShopParams = { ...params, ...changes };
  if (!("page" in changes)) delete next.page;
  const onBase = base && Object.entries(base.locked).every(([k, v]) => next[k as keyof ShopParams] === v);
  const qs = new URLSearchParams();
  for (const key of SHOP_PARAMS) {
    const v = next[key];
    if (!v || (key === "page" && v === "1") || (onBase && key in base.locked)) continue;
    qs.set(key, v);
  }
  const s = qs.toString();
  return `${onBase ? base.path : `/${locale}/shop`}${s ? `?${s}` : ""}`;
}

/** Toggle one value in a comma-separated list param. */
export function toggleList(current: string | undefined, value: string): string {
  const set = new Set((current ?? "").split(",").filter(Boolean));
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return [...set].join(",");
}
