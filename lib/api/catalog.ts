import { cacheLife, cacheTag } from "next/cache";
import { ApiError, apiFetch } from "./client";
import { homeSchema, navigationSchema, productPageSchema, searchResultsSchema, searchSchema, sitemapSchema, stockSchema } from "./schemas";
import { getLocale } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import type { ShopParams } from "@/lib/shop";

/**
 * Cached catalogue reads for server components. Each entry is keyed by locale (read from the
 * root `[locale]` param inside the cached scope) and refreshed in the background, the Cache
 * Components equivalent of ISR. The API caches the same data for 2–10 minutes on its side.
 */

export async function getHome() {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("home");
  return apiFetch("/home", homeSchema, { locale: await getLocale() });
}

export async function getNavigation() {
  "use cache";
  cacheLife({ stale: 60, revalidate: 600, expire: 86_400 });
  cacheTag("navigation");
  return apiFetch("/navigation", navigationSchema, { locale: await getLocale() });
}

/** Uncached: called per keystroke through the search route handler. The API caches results. */
export async function searchSuggest(q: string, locale: Locale) {
  return apiFetch(`/search/suggest?q=${encodeURIComponent(q)}`, searchSchema, { locale, timeoutMs: 5_000 });
}

/**
 * One page of /shop results. Cached per (params, locale) for two minutes, like the API's own
 * cache, so repeated and back/forward visits are instant. Params arrive normalised and sorted.
 */
export async function getSearchResults(params: ShopParams, locale: Locale) {
  "use cache";
  cacheLife({ stale: 30, revalidate: 120, expire: 3_600 });
  cacheTag("search");
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
  return apiFetch(`/search?${qs}`, searchResultsSchema, { locale, timeoutMs: 10_000 });
}

/**
 * A product page's data, or null when the product doesn't exist or isn't for sale (API 404).
 * Cached per (slug, locale) like the home data; prices refresh within five minutes.
 */
export async function getProduct(slug: string, locale: Locale) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("product", `product:${slug}`);
  try {
    return await apiFetch(`/product/${encodeURIComponent(slug)}`, productPageSchema, { locale });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Live stock (asks suppliers): uncached, called from the browser through /api/stock. */
export async function getStock(slug: string, locale: Locale) {
  return apiFetch(`/product/${encodeURIComponent(slug)}/stock`, stockSchema, { locale, timeoutMs: 15_000 });
}

/** Category tree and product slugs for sitemap.xml (same sources as the current site's sitemap). */
export async function getSitemapData() {
  "use cache";
  cacheLife("hours");
  cacheTag("sitemap");
  return apiFetch("/sitemap", sitemapSchema, { locale: "en", timeoutMs: 20_000 });
}
