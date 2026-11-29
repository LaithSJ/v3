import { shopper } from "@/lib/api/shopper";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import ShopResults from "@/components/shop/ShopResults";
import ShopSkeleton from "@/components/shop/ShopSkeleton";
import ChildChips from "@/components/shop/ChildChips";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getSearchResults } from "@/lib/api/catalog";
import { getShopNode } from "@/lib/api/tree";
import { normaliseShopParams, type ShopBase, type ShopParams } from "@/lib/shop";
import { SITE_NAME, SITE_URL, alternates, jsonLd, robotsMeta } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { ShopNode } from "@/lib/api/tree";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/shop/Shop.module.css";

type Params = Promise<{ locale: string; category: string; path?: string[] }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The current site's catalogue URLs: /shop/{category}[/{brand}[/{brand-country}[/{sub-brand}]]].
 * Each is the search results page fixed to that node (indexable, unlike /shop?…), with the node's
 * SEO from the reporting_names table and chips for the next level down.
 */
const segmentsOf = (category: string, path?: string[]) => [category, ...(path ?? [])];
const urlPath = (segments: string[]) => `/shop/${segments.map(encodeURIComponent).join("/")}`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ category, path }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const segments = segmentsOf(category, path);
  const node = await getShopNode(segments, locale, who);
  if (!node) return { title: { absolute: "Not Found | Egiftly" }, robots: { index: false } };
  // English: the live site writes the names from the URL slugs ("Playstation Psn Usa"), and these titles are what the pages rank with, so keep them.
  // Arabic has no live wording worth keeping (live sends English there), so it uses the real, translated names.
  const names = locale === "en" ? segments.map((x) => x.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")) : levelList(node).map((l) => l.name);
  const leaf = names[names.length - 1];
  // Four levels deep (sub-brand): the current site leaves the brand out of the parents ("Shahid Vip | Shahid Kuwait | Entertainment").
  const parents = names.length === 4 ? [names[0], names[2]] : names.slice(0, -1);
  // The current site's wording ("Steam Gift Cards | Gaming | Egiftly"), in the page's language. The catalogue's own seo.title/description are NOT used:
  // the live site ignores them, and these titles are what the indexed pages rank with today.
  const title = names.length === 1 ? fmt(dict.tree.metaCategory, { name: leaf }) : fmt(dict.tree.metaDeep, { name: leaf, parents: [...parents].reverse().join(" | ") });
  const description = fmt(names.length === 1 ? dict.tree.descCategory : dict.tree.descDeep, { name: leaf });
  const url = `${SITE_URL}/${locale}${urlPath(segments)}`;
  return {
    title: { absolute: title },
    description,
    // every real node stays indexable, as on the current site (they are all in its sitemap); only a staging build says noindex
    robots: robotsMeta(true),
    alternates: alternates(locale, urlPath(segments)),
    openGraph: { title, description, url, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, ...(node.seo.image ? { images: [{ url: node.seo.image, alt: title }] } : {}) },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Blocking on purpose: the 404 for an unknown category must be decided before the first byte (see the product page), and that needs the visitor's identity. The node is cached. */
export const instant = false;

export default async function ShopTreePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  // real 404 status before the shell streams (see the card page)
  const [{ category, path }, locale, who] = await Promise.all([params, getLocale(), shopper()]);
  if (!(await getShopNode(segmentsOf(category, path), locale, who))) notFound();
  return (
    <div className={`container ${s.shop}`}>
      <Suspense fallback={<ShopSkeleton browse />}>
        <Tree params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function levelList(node: ShopNode) {
  const l = node.levels;
  return [l.category, l.brand, l.brandCountry, l.subBrand].filter((x): x is { slug: string; name: string } => Boolean(x));
}

async function Tree({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ category, path }, raw, locale, dict, who] = await Promise.all([params, searchParams, getLocale(), getDictionary(), shopper()]);
  const segments = segmentsOf(category, path);
  const node = await getShopNode(segments, locale, who);
  if (!node) notFound();

  const l = node.levels;
  // the URL fixes these filters; anything else (region, price, sort, page, q…) comes from the query
  const locked: ShopParams = {
    category: l.category.slug,
    ...(l.brand ? { brand: l.brand.slug } : {}),
    ...(l.brandCountry ? { brand_country: l.brandCountry.slug } : {}),
    ...(l.subBrand ? { sub_brand: l.subBrand.slug } : {}),
  };
  const extra = normaliseShopParams(raw);
  // the path decides these; any other (a second brand, a sub-brand under a brand page, region, price...) is a filter on this page
  for (const k of Object.keys(locked) as (keyof ShopParams)[]) delete extra[k];
  const params2: ShopParams = { ...extra, ...locked };

  // On a brand, each region that is exactly one of its country pages (Shahid KW = Shahid Kuwait) is reached by level,
  // like the current site, not by a ?region= filter: the Region filter links there, and an old ?region= URL redirects.
  const regionLinks = node.level === "brand" ? regionLinksOf(node, segments, locale) : undefined;
  const wanted = extra.region?.split(",").filter(Boolean) ?? [];
  if (regionLinks && wanted.length === 1 && regionLinks[wanted[0].toUpperCase()]) {
    const keep = new URLSearchParams(Object.entries(extra).filter(([k, v]) => k !== "region" && v) as [string, string][]);
    redirect(regionLinks[wanted[0].toUpperCase()] + (keep.size ? `?${keep}` : ""));
  }
  // On a category, each brand is a level page of its own; the Brand filter goes there (a ?brand= on this page would be ignored).
  const brandLinks = node.level === "category" ? Object.fromEntries(node.children.map((c) => [c.slug, `/${locale}${urlPath([...segments, c.slug])}`])) : undefined;
  const pickedBrands = extra.brand?.split(",").filter(Boolean) ?? [];
  if (brandLinks && pickedBrands.length === 1 && brandLinks[pickedBrands[0]]) {
    const keep = new URLSearchParams(Object.entries(extra).filter(([k, v]) => k !== "brand" && v) as [string, string][]);
    redirect(brandLinks[pickedBrands[0]] + (keep.size ? `?${keep}` : ""));
  }
  const base: ShopBase = { path: `/${locale}${urlPath(segments)}`, locked, regionLinks, brandLinks };

  const data = await getSearchResults(params2, locale, who);
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };
  const crumbs = levelList(node).map((lv, i) => ({ name: lv.name, href: `/${locale}${urlPath(segments.slice(0, i + 1))}` }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs(crumbs, locale, dict)) }} />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        {crumbs.map((c, i) => (
          <span key={c.href} className={s.crumbItem}>
            <Icon name="chevron-right" className="i-xs flip" />
            {i === crumbs.length - 1 ? <b>{c.name}</b> : <Link href={c.href}>{c.name}</Link>}
          </span>
        ))}
      </nav>
      <ShopResults
        data={data}
        params={params2}
        locale={locale}
        t={dict.shop}
        labels={labels}
        base={base}
        heading={crumbs[crumbs.length - 1].name}
        extra={<Children node={node} segments={segments} locale={locale} dict={dict} />}
      />
    </>
  );
}

/** Region code -> country page URL, for the children that cover exactly one region and whose region no other child covers. */
function regionLinksOf(node: ShopNode, segments: string[], locale: Locale): Record<string, string> {
  const owners = new Map<string, string[]>();
  for (const c of node.children) if (c.regions.length === 1) owners.set(c.regions[0], [...(owners.get(c.regions[0]) ?? []), c.slug]);
  const links: Record<string, string> = {};
  for (const [code, slugs] of owners) if (slugs.length === 1) links[code] = `/${locale}${urlPath([...segments, slugs[0]])}`;
  return links;
}

const CHILDREN_SHOWN = 8;

/** The next level down (brands of a category, countries of a brand, plans of a country). */
function Children({ node, segments, locale, dict }: { node: ShopNode; segments: string[]; locale: Locale; dict: Dictionary }) {
  if (node.level === "subBrand" || node.children.length < 2) return null;
  const nf = new Intl.NumberFormat(intlLocale(locale));
  const items = node.children.map((c) => ({
    slug: c.slug,
    name: c.name,
    meta: fmtCount(dict.pdp.cards, c.count, locale, nf.format(c.count)),
    href: `/${locale}${urlPath([...segments, c.slug])}`,
  }));
  return (
    <nav className={s.children} aria-label={dict.tree.browse[node.level]}>
      <span>{dict.tree.browse[node.level]}</span>
      <ChildChips items={items} shown={CHILDREN_SHOWN} moreLabel={fmt(dict.tree.more, { n: nf.format(items.length - CHILDREN_SHOWN) })} lessLabel={dict.tree.less} />
    </nav>
  );
}

function breadcrumbs(crumbs: { name: string; href: string }[], locale: Locale, dict: Dictionary) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
      // the current site's markup has "All Gift Cards" (/shop) between Home and the category; kept so the structured data does not change
      { "@type": "ListItem", position: 2, name: dict.tree.allCrumb, item: `${SITE_URL}/${locale}/shop` },
      ...crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 3, name: c.name, item: `${SITE_URL}${c.href}` })),
    ],
  };
}
