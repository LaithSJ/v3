import "server-only";
import type { Metadata } from "next";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { SITE_NAME, SITE_URL, alternates } from "@/lib/seo";

/**
 * Title, description, canonical and hreflang for the contact, bulk-order and API pages. Titles and descriptions are the
 * current site's. The page is indexable, like the current one (the sitemap lists all three).
 */
export async function formPageMetadata(kind: "contact" | "bulk" | "documentation", path: string): Promise<Metadata> {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.forms[kind];
  return {
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    alternates: alternates(locale, path),
    openGraph: { title: t.metaTitle, description: t.metaDescription, url: `${SITE_URL}/${locale}${path}`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME },
    twitter: { card: "summary", title: t.metaTitle, description: t.metaDescription },
  };
}
