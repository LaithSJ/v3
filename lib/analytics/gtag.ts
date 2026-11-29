"use client";

/**
 * Typed Google Analytics 4 helpers. Every function is safe to call anywhere in the browser: when gtag is not loaded (staging, empty IDs,
 * Do Not Track, ad blocker, server render) they do nothing. Amounts are USD, the currency the API prices in, never the display currency.
 *
 * PRIVACY: nothing here accepts an email, name, user id, order code, reveal token, gateway id, player id or query string. Page paths are
 * cleaned by `safePath`; items carry only product and brand names that are already public on the shop.
 */
import type { CartLine } from "@/components/providers/SiteProvider";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

export const CURRENCY = "USD";

export type GaItem = { item_id: string; item_name: string; item_brand: string; item_category: string; price: number; quantity: number; currency: string };

const money = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

/**
 * Events that fired before gtag was ready (the product page's view_item runs while the page hydrates, a moment before the tag loads).
 * They are only kept when the server said analytics is on for this page (`<html data-analytics>`), so a staging build, empty IDs or a
 * disabled site queue nothing; the queue is capped.
 */
const pending: Array<[string, Record<string, unknown>]> = [];

/** Sends one event; does nothing when gtag is absent (and analytics is not enabled for this page). */
export function track(name: string, params?: Record<string, unknown>): void {
  try {
    if (typeof window === "undefined") return;
    if (typeof window.gtag === "function") return void window.gtag("event", name, params ?? {});
    if (document.documentElement.dataset.analytics === "ga" && pending.length < 50) pending.push([name, params ?? {}]);
  } catch {
    /* analytics must never break a page */
  }
}

/** Defines gtag, configures the property (no automatic page view: the app sends its own) and sends what was waiting. Safe to call twice. */
export function startGtag(id: string): void {
  try {
    if (typeof window.gtag === "function") return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // gtag.js reads `arguments` objects from the data layer, not arrays
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", id, { send_page_view: false });
    for (const [name, params] of pending.splice(0)) window.gtag("event", name, params);
  } catch {
    /* ignore */
  }
}

// ------------------------------------------------------------------------------------------------ items
type Itemish = { id: number | string; name: string; brandName: string; categoryName: string; price: number; quantity: number };

export function gaItem(i: Itemish): GaItem {
  return { item_id: String(i.id), item_name: i.name, item_brand: i.brandName, item_category: i.categoryName, price: money(i.price), quantity: Math.max(1, Math.round(i.quantity)), currency: CURRENCY };
}

/** A cart line or product page product. `quantity` overrides the line's own (the amount just added). */
export function itemOfProduct(p: Pick<CartLine, "id" | "name" | "brand" | "category" | "price">, quantity = 1): GaItem {
  return gaItem({ id: p.id, name: p.name, brandName: p.brand.name, categoryName: p.category.name, price: p.price, quantity });
}

const total = (items: GaItem[]) => money(items.reduce((a, i) => a + i.price * i.quantity, 0));

// ------------------------------------------------------------------------------------------------ events
export function pageView(path: string, origin: string): void {
  track("page_view", { page_path: path, page_location: `${origin}${path}` });
}
export function viewItem(item: GaItem): void {
  track("view_item", { currency: CURRENCY, value: money(item.price * item.quantity), items: [item] });
}
/** `item.quantity` is the amount ADDED, not the line's new total. */
export function addToCart(item: GaItem): void {
  track("add_to_cart", { currency: CURRENCY, value: money(item.price * item.quantity), items: [item] });
}
export function beginCheckout(items: GaItem[], value: number = total(items)): void {
  track("begin_checkout", { currency: CURRENCY, value: money(value), items });
}
export function purchase(transactionId: string, value: number, items: GaItem[]): void {
  track("purchase", { transaction_id: transactionId, currency: CURRENCY, value: money(value), items });
}
export function signUp(method: string): void {
  track("sign_up", { method });
}
export function login(method: string): void {
  track("login", { method });
}
/** Custom event: a wallet top-up request was sent. Only the method (e.g. instapay): never an amount, phone number or receipt. */
export function walletFundRequest(method: string): void {
  track("wallet_fund_request", { method });
}

// ------------------------------------------------------------------------------------------------ once-only guards
/** Runs `fn` the first time `key` is seen in this browser tab session (sessionStorage); storage blocked: still once per page load. */
const memory = new Set<string>();
export function once(key: string, fn: () => void, persist: "session" | "local" = "session"): void {
  if (memory.has(key)) return;
  memory.add(key);
  try {
    const store = persist === "local" ? window.localStorage : window.sessionStorage;
    if (store.getItem(key)) return;
    store.setItem(key, "1");
  } catch {
    /* storage blocked: the in-memory guard still keeps it to once per page load */
  }
  fn();
}

// ------------------------------------------------------------------------------------------------ paths
/**
 * The path an event may carry: no query string, no hash, and identifiers that belong to one customer are replaced by a placeholder
 * (a top-up order number, a support ticket reference). The account area is reported by section only.
 */
export function safePath(pathname: string): string {
  const path = (pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  return path
    .replace(/^(\/(?:en|ar)\/direct\/order\/)[^/]+/, "$1:number")
    .replace(/^(\/(?:en|ar)\/account\/support\/)[^/]+/, "$1:ref");
}
