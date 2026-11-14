import type { MetadataRoute } from "next";
import { getSitemapData } from "@/lib/api/catalog";
import { SITE_URL } from "@/lib/seo";

/**
 * Same structure as the current site's sitemap: one entry per page with its English URL and
 * en/ar alternates — home, shop, contact, bulk and docs, every category / brand / region path of
 * the shop tree, and every product page.
 */
type Node = { slug: string; children: Node[] };

function flatten(nodes: Node[], parent: string[] = []): string[][] {
  return nodes.flatMap((n) => [[...parent, n.slug], ...flatten(n.children, [...parent, n.slug])]);
}

const entry = (path: string, lastModified: Date, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"], priority: number) => ({
  url: `${SITE_URL}/en${path}`,
  lastModified,
  changeFrequency,
  priority,
  alternates: { languages: { en: `${SITE_URL}/en${path}`, ar: `${SITE_URL}/ar${path}` } },
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await getSitemapData().catch(() => ({ tree: [], products: [] }));
  const now = new Date();

  const pages = [
    entry("", now, "daily", 1.0),
    entry("/shop", now, "daily", 0.9),
    entry("/contact-us", now, "monthly", 0.6),
    entry("/site/bulk", now, "monthly", 0.7),
    entry("/site/documentation", now, "monthly", 0.6),
  ];

  const shop = flatten(data.tree).map((segments) =>
    entry(`/shop/${segments.map(encodeURIComponent).join("/")}`, now, "weekly", segments.length === 1 ? 0.7 : segments.length === 2 ? 0.65 : 0.6),
  );

  const products = data.products.map((p) =>
    entry(`/card/${p.slug}`, p.lastUpdatedAt ? new Date(p.lastUpdatedAt.replace(" ", "T") + "Z") : now, "weekly", 0.8),
  );

  return [...pages, ...shop, ...products];
}
