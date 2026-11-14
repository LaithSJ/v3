import "server-only";
import type { Locale } from "@/i18n/config";

export const SITE_URL = (process.env.SITE_URL ?? "https://egiftly.com").replace(/\/$/, "");
export const SITE_NAME = "Egiftly";
export const OG_IMAGE = `${SITE_URL}/media/logo.webp`;
export const SUPPORT_EMAIL = "info@e-giftly.com";

/**
 * canonical + hreflang exactly as the current site emits them: canonical is the page in its own
 * language; alternates en, ar and x-default (→ /en).
 */
export function alternates(locale: Locale, path = "") {
  return {
    canonical: `${SITE_URL}/${locale}${path}`,
    languages: {
      en: `${SITE_URL}/en${path}`,
      ar: `${SITE_URL}/ar${path}`,
      "x-default": `${SITE_URL}/en${path}`,
    },
  };
}

/**
 * JSON for a <script type="application/ld+json">. JSON.stringify does not escape "</script>",
 * so <, > and & are escaped to keep catalogue text from breaking out of the tag.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
