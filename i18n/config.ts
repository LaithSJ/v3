export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Cookie the old site already used for a visitor's chosen language; kept so the choice carries over. */
export const LOCALE_COOKIE = "locale";

export const isLocale = (value: string | undefined | null): value is Locale =>
  !!value && (LOCALES as readonly string[]).includes(value);

export const dirOf = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");

/** BCP 47 tag for Intl formatting. Arabic keeps Latin digits for prices and counts. */
export const intlLocale = (locale: Locale) => (locale === "ar" ? "ar-u-nu-latn" : "en-US");
