import { cacheLife, cacheTag } from "next/cache";
import { ApiError, apiFetch } from "./client";
import { contentSchema, homeSchema, navigationSchema, productPageSchema, searchResultsSchema, searchSchema, sitemapSchema, stockSchema } from "./schemas";
import { getLocale } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import type { Shopper } from "./shopper";
import type { ShopParams } from "@/lib/shop";
import { topupBrandsSchema, topupPageSchema } from "@/lib/topup/schemas";
import { rangeListSchema, rangeProductSchema } from "@/lib/range/schemas";

/**
 * Cached catalogue reads for server components. Each entry is keyed by locale (read from the
 * root `[locale]` param inside the cached scope) and refreshed in the background, the Cache
 * Components equivalent of ISR. The API caches the same data for 2–10 minutes on its side.
 */

export async function getHome(who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("home");
  return apiFetch("/home", homeSchema, { locale: await getLocale(), ...who });
}

export async function getNavigation(who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 600, expire: 86_400 });
  cacheTag("navigation");
  return apiFetch("/navigation", navigationSchema, { locale: await getLocale(), ...who });
}

/** Uncached: called per keystroke through the search route handler. The API caches results. */
export async function searchSuggest(q: string, locale: Locale, who: Shopper) {
  return apiFetch(`/search/suggest?q=${encodeURIComponent(q)}`, searchSchema, { locale, ...who, timeoutMs: 5_000 });
}

/**
 * One page of /shop results. Cached per (params, locale) for two minutes, like the API's own
 * cache, so repeated and back/forward visits are instant. Params arrive normalised and sorted.
 */
export async function getSearchResults(params: ShopParams, locale: Locale, who: Shopper) {
  "use cache";
  cacheLife({ stale: 30, revalidate: 120, expire: 3_600 });
  cacheTag("search");
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
  return apiFetch(`/search?${qs}`, searchResultsSchema, { locale, ...who, timeoutMs: 10_000 });
}

/**
 * A product page's data, or null when the product doesn't exist or isn't for sale (API 404).
 * Cached per (slug, locale, shopper) like the home data; prices refresh within five minutes.
 */
export async function getProduct(slug: string, locale: Locale, who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("product", `product:${slug}`);
  try {
    return await apiFetch(`/product/${encodeURIComponent(slug)}`, productPageSchema, { locale, ...who });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Live stock (asks suppliers): uncached, called from the browser through /api/stock. */
export async function getStock(slug: string, locale: Locale, who: Shopper) {
  return apiFetch(`/product/${encodeURIComponent(slug)}/stock`, stockSchema, { locale, ...who, timeoutMs: 15_000 });
}

/** Category tree and product slugs for sitemap.xml (same sources as the current site's sitemap). */
export async function getSitemapData() {
  "use cache";
  cacheLife("hours");
  cacheTag("sitemap");
  return apiFetch("/sitemap", sitemapSchema, { locale: "en", token: "", country: "", timeoutMs: 20_000 }); // crawlers: no session (empty Authorization), not in a ruled country
}

/** The CMS text of one public page (about-us, faq, privacy, refund, terms), or null when it has none in this language (API 404). Cached for an hour. */
export async function getContentPage(page: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag("content", `content:${page}`);
  try {
    const data = await apiFetch(`/content/${encodeURIComponent(page)}`, contentSchema, { locale: await getLocale(), token: "", country: "" });
    return data.html;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Brands that can be topped up right now (the /direct picker). Prices refresh within five minutes. */
export async function getTopupBrands(who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("topups");
  return apiFetch("/topups", topupBrandsSchema, { locale: await getLocale(), ...who });
}

/** One brand's top-up page data, or null when it doesn't exist or has nothing that can be bought now (API 404). */
export async function getTopupBrand(slug: string, who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("topups", `topup:${slug}`);
  try {
    return await apiFetch(`/topups/${encodeURIComponent(slug)}`, topupPageSchema, { locale: await getLocale(), ...who });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Open-amount products that can be bought now (the /range picker). Prices refresh within five minutes. */
export async function getRanges(who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("ranges");
  return apiFetch("/ranges", rangeListSchema, { locale: await getLocale(), ...who });
}

/** One open-amount product, or null when it doesn't exist or can't be bought now (API 404). */
export async function getRange(slug: string, who: Shopper) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 86_400 });
  cacheTag("ranges", `range:${slug}`);
  try {
    return await apiFetch(`/ranges/${encodeURIComponent(slug)}`, rangeProductSchema, { locale: await getLocale(), ...who });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
