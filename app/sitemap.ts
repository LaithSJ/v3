import type { MetadataRoute } from "next";
import { getRanges, getSitemapData, getTopupBrands } from "@/lib/api/catalog";
import { NOINDEX, SITE_URL } from "@/lib/seo";

/**
 * Same structure as the current site's sitemap: one entry per page with its English URL and
 * en/ar alternates — home, shop, contact, bulk and docs, every category / brand / region path of
 * the shop tree, and every product page.
 */
type Node = { slug: string; children: Node[] };

function flatten(nodes: Node[], parent: string[] = []): string[][] {
  return nodes.flatMap((n) => [[...parent, n.slug], ...flatten(n.children, [...parent, n.slug])]);
}

/** lastModified only when the data has a real date: an invented "now" on every request teaches crawlers to ignore the field. */
const entry = (path: string, lastModified: Date | undefined, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"], priority: number) => ({
  url: `${SITE_URL}/en${path}`,
  ...(lastModified ? { lastModified } : {}),
  changeFrequency,
  priority,
  alternates: { languages: { en: `${SITE_URL}/en${path}`, ar: `${SITE_URL}/ar${path}` } },
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (NOINDEX) return []; // staging: nothing to submit (robots.txt disallows everything too)
  // A failure here must surface as an error (crawlers retry), not as a short sitemap that looks like pages were removed.
  const data = await getSitemapData();
  // Only what can be bought right now: the pickers list exactly those. Failure only leaves the new sections out for this run.
  const crawler = { token: "", country: "" };
  const [topups, ranges] = await Promise.all([
    getTopupBrands(crawler).then((r) => r.brands.filter((b) => b.products > 0)).catch(() => []),
    getRanges(crawler).then((r) => r.items).catch(() => []),
  ]);

  const pages = [
    entry("", undefined, "daily", 1.0),
    entry("/shop", undefined, "daily", 0.9),
    entry("/contact-us", undefined, "monthly", 0.6),
    entry("/site/bulk", undefined, "monthly", 0.7),
    entry("/site/documentation", undefined, "monthly", 0.6),
    ...(topups.length ? [entry("/direct", undefined, "daily", 0.8)] : []),
    ...(ranges.length ? [entry("/range", undefined, "daily", 0.8)] : []),
  ];

  const shop = flatten(data.tree).map((segments) =>
    entry(`/shop/${segments.map(encodeURIComponent).join("/")}`, undefined, "weekly", segments.length === 1 ? 0.7 : segments.length === 2 ? 0.65 : 0.6),
  );

  const products = data.products.map((p) =>
    entry(`/card/${p.slug}`, p.lastUpdatedAt ? new Date(p.lastUpdatedAt.replace(" ", "T") + "Z") : undefined, "weekly", 0.8),
  );

  const direct = topups.map((b) => entry(`/direct/${encodeURIComponent(b.slug)}`, undefined, "daily", 0.7));
  const range = ranges.map((r) => entry(`/range/${encodeURIComponent(r.slug)}`, undefined, "daily", 0.7));

  return [...pages, ...shop, ...products, ...direct, ...range];
}
