/** The public CMS pages under /site/, and the dictionary keys of their names (footer.*) and texts (sitePages.*). */
export const SITE_PAGES = [
  { slug: "about-us", name: "about_us", meta: "about" },
  { slug: "faq", name: "faq", meta: "faq" },
  { slug: "privacy", name: "privacy", meta: "privacy" },
  { slug: "refund", name: "refund", meta: "refund" },
  { slug: "terms", name: "terms", meta: "terms" },
] as const;
export type SitePage = (typeof SITE_PAGES)[number];
export const sitePage = (slug: string): SitePage | undefined => SITE_PAGES.find((p) => p.slug === slug);
