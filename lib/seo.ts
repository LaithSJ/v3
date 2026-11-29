import "server-only";
import type { Locale } from "@/i18n/config";
import { noindexFor } from "@/lib/seo-flags";

export const SITE_URL = (process.env.SITE_URL ?? "https://e-giftly.com").replace(/\/$/, "");

/** True on every build except production on the real domain with SEO_NOINDEX=false (see lib/seo-flags.ts). */
export const NOINDEX = noindexFor(process.env);

/** The robots meta for a page: what the page wants, unless this is a staging build, which is never indexed. */
export const robotsMeta = (index: boolean, follow = true) => (NOINDEX ? { index: false, follow: false } : { index, follow });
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

/** The Organization block (same facts the home page emits; also used on the contact, bulk and API pages, as on the current site). */
export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/media/logo.webp`,
    contactPoint: [{ "@type": "ContactPoint", email: SUPPORT_EMAIL, contactType: "customer support", availableLanguage: ["English", "Arabic"] }],
  };
}

/**
 * JSON for a <script type="application/ld+json">. JSON.stringify does not escape "</script>",
 * so <, > and & are escaped to keep catalogue text from breaking out of the tag.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
