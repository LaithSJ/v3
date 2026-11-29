import { intlLocale, type Locale } from "@/i18n/config";

export type DisplayCurrency = { code: string; rate: number };
export const USD: DisplayCurrency = { code: "USD", rate: 1 };

const SYMBOL_CURRENCIES = new Set(["USD", "EUR", "GBP"]);

/**
 * A USD amount shown in the visitor's display currency (converted at the API's rate). Prices use
 * the same "$4.75" / "EGP 266.00" / "JOD 7.21" form in both languages, always 2 decimals (JOD's
 * default of 3 is overridden); the locale argument is kept for callers.
 */
export function formatPrice(usd: number, currency: DisplayCurrency, _locale: Locale, whole = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.code,
    currencyDisplay: SYMBOL_CURRENCIES.has(currency.code) ? "narrowSymbol" : "code",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(usd * currency.rate);
}

export function formatCount(n: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale(locale)).format(n);
}

/** Counts shown as "1,300+": rounded down to a friendly step so the claim stays true. */
export function formatCountPlus(n: number, locale: Locale): string {
  const step = n >= 1000 ? 100 : n >= 100 ? 10 : 1;
  const text = `${formatCount(Math.floor(n / step) * step, locale)}+`;
  // In right-to-left text a trailing "+" would jump to the left of the number ("+1,400"): isolate it as one left-to-right unit.
  return locale === "ar" ? `\u2066${text}\u2069` : text;
}
