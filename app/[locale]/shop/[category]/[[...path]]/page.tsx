import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import ShopResults from "@/components/shop/ShopResults";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getSearchResults } from "@/lib/api/catalog";
import { getShopNode } from "@/lib/api/tree";
import { normaliseShopParams, type ShopBase, type ShopParams } from "@/lib/shop";
import { SITE_NAME, SITE_URL, alternates, jsonLd } from "@/lib/seo";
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
  const [{ category, path }, locale, dict] = await Promise.all([params, getLocale(), getDictionary()]);
  const segments = segmentsOf(category, path);
  const node = await getShopNode(segments, locale);
  if (!node) return { title: { absolute: "Not Found | Egiftly" }, robots: { index: false } };
  const names = levelList(node).map((l) => l.name);
  const leaf = names[names.length - 1];
  const title = node.seo.title ?? (names.length === 1 ? fmt(dict.tree.metaCategory, { name: leaf }) : fmt(dict.tree.metaDeep, { name: leaf, parents: names.slice(0, -1).reverse().join(" | ") }));
  const description = node.seo.description ?? fmt(names.length === 1 ? dict.tree.descCategory : dict.tree.descDeep, { name: leaf });
  const url = `${SITE_URL}/${locale}${urlPath(segments)}`;
  return {
    title: { absolute: title },
    description,
    ...(node.seo.keywords ? { keywords: node.seo.keywords } : {}),
    // a real node with nothing for sale right now: keep the URL alive, but don't index an empty page
    robots: { index: node.productCount > 0, follow: true },
    alternates: alternates(locale, urlPath(segments)),
    openGraph: { title, description, url, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, ...(node.seo.image ? { images: [{ url: node.seo.image, alt: title }] } : {}) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function ShopTreePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <main className={`container ${s.shop}`}>
      <Suspense fallback={<div className={s.skeleton}><div className={s.skHead} /></div>}>
        <Tree params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function levelList(node: ShopNode) {
  const l = node.levels;
  return [l.category, l.brand, l.brandCountry, l.subBrand].filter((x): x is { slug: string; name: string } => Boolean(x));
}

async function Tree({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ category, path }, raw, locale, dict] = await Promise.all([params, searchParams, getLocale(), getDictionary()]);
  const segments = segmentsOf(category, path);
  const node = await getShopNode(segments, locale);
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
  for (const k of ["category", "brand", "brand_country", "sub_brand"] as const) delete extra[k];
  const params2: ShopParams = { ...extra, ...locked };
  const base: ShopBase = { path: `/${locale}${urlPath(segments)}`, locked };

  const data = await getSearchResults(params2, locale);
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

const CHILDREN_SHOWN = 8;

/**
 * The next level down (brands of a category, countries of a brand, plans of a country). The
 * first 8 show; the rest open from "+N more" (a <details>, so the links stay in the HTML).
 */
function Children({ node, segments, locale, dict }: { node: ShopNode; segments: string[]; locale: Locale; dict: Dictionary }) {
  if (node.level === "subBrand" || node.children.length < 2) return null;
  const nf = new Intl.NumberFormat(intlLocale(locale));
  const chip = (c: ShopNode["children"][number]) => (
    <Link key={c.slug} href={`/${locale}${urlPath([...segments, c.slug])}`} className={s.child}>
      <b>{c.name}</b>
      <small>{fmtCount(dict.pdp.cards, c.count, locale, nf.format(c.count))}</small>
    </Link>
  );
  const rest = node.children.slice(CHILDREN_SHOWN);
  return (
    <nav className={s.children} aria-label={dict.tree.browse[node.level]}>
      <span>{dict.tree.browse[node.level]}</span>
      <div className={s.childList}>
        {node.children.slice(0, CHILDREN_SHOWN).map(chip)}
        {rest.length ? (
          <details className={s.moreChildren}>
            <summary>{fmt(dict.tree.more, { n: nf.format(rest.length) })}</summary>
            <div className={s.childList}>{rest.map(chip)}</div>
          </details>
        ) : null}
      </div>
    </nav>
  );
}

function breadcrumbs(crumbs: { name: string; href: string }[], locale: Locale, dict: Dictionary) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
      ...crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 2, name: c.name, item: `${SITE_URL}${c.href}` })),
    ],
  };
}
