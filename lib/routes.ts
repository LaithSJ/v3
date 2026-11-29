import type { Locale } from "@/i18n/config";

/**
 * URL builders. Paths match the current site exactly (SEO): every page is locale-prefixed and
 * shop pages are /shop/{category}/{brand}, products /card/{slug}.
 */
export const routes = {
  home: (l: Locale) => `/${l}`,
  shop: (l: Locale, query?: Record<string, string>) => `/${l}/shop${query ? `?${new URLSearchParams(query)}` : ""}`,
  category: (l: Locale, category: string) => `/${l}/shop/${encodeURIComponent(category)}`,
  brand: (l: Locale, category: string, brand: string) => `/${l}/shop/${encodeURIComponent(category)}/${encodeURIComponent(brand)}`,
  product: (l: Locale, slug: string) => `/${l}/card/${encodeURIComponent(slug)}`,
  site: (l: Locale, page: "faq" | "terms" | "privacy" | "refund" | "about-us" | "bulk" | "documentation") => `/${l}/site/${page}`,
  contact: (l: Locale) => `/${l}/contact-us`,
  login: (l: Locale, next?: string) => `/${l}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`,
  register: (l: Locale, next?: string) => `/${l}/register${next ? `?next=${encodeURIComponent(next)}` : ""}`,
  forgotPassword: (l: Locale) => `/${l}/forgot-password`,
  favorites: (l: Locale) => `/${l}/favorites`,
  orders: (l: Locale) => `/${l}/account/orders`,
  /** One gift-card or open-amount order's page (the id the order list gives). */
  order: (l: Locale, id: number) => `/${l}/order/pending?id=${id}`,
  wallet: (l: Locale) => `/${l}/account/wallet`,
  walletFund: (l: Locale) => `/${l}/account/wallet/fund`,
  walletHistory: (l: Locale) => `/${l}/account/wallet/history`,
  /** Direct top-up: the brand picker, one brand's page, an order's status and the customer's list. */
  direct: (l: Locale) => `/${l}/direct`,
  directBrand: (l: Locale, slug: string) => `/${l}/direct/${encodeURIComponent(slug)}`,
  directOrder: (l: Locale, number: string) => `/${l}/direct/order/${encodeURIComponent(number)}`,
  /** Open amount: the picker and one product (same paths as the current site). */
  range: (l: Locale) => `/${l}/range`,
  rangeProduct: (l: Locale, slug: string) => `/${l}/range/${encodeURIComponent(slug)}`,
  security: (l: Locale) => `/${l}/account/security`,
  support: (l: Locale) => `/${l}/account/support`,
  supportNew: (l: Locale) => `/${l}/account/support/new`,
  supportTicket: (l: Locale, ref: string) => `/${l}/account/support/${ref}`,
  topups: (l: Locale) => `/${l}/account/top-ups`,
  checkout: (l: Locale) => `/${l}/checkout`,
  /** The "checking your items" step between the cart and checkout. */
  checkoutReview: (l: Locale) => `/${l}/checkout/review`,
  /** Same path in the other language (language switcher, hreflang). */
  switchLocale: (pathname: string, to: Locale) => pathname.replace(/^\/(en|ar)(?=\/|$)/, `/${to}`),
};
