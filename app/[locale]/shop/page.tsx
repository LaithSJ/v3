import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import ShopResults from "@/components/shop/ShopResults";
import type { ProductLabels } from "@/components/ui/ProductCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getSearchResults } from "@/lib/api/catalog";
import { normaliseShopParams } from "@/lib/shop";
import { alternates } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import s from "@/components/shop/Shop.module.css";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * /shop: search results and browsing with filters. Same URL and indexing rules as the current
 * site (noindex: results pages are not landing pages; category pages are). The header, title
 * and breadcrumbs are in the static shell; results stream in once the query is known.
 */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const [dict, locale, raw] = await Promise.all([getDictionary(), getLocale(), searchParams]);
  const q = normaliseShopParams(raw).q;
  return {
    title: { absolute: q ? fmt(dict.shop.metaQuery, { q }) : dict.shop.metaAll },
    robots: { index: false, follow: true },
    alternates: alternates(locale, "/shop"),
  };
}

export default async function ShopPage({ searchParams }: { searchParams: SearchParams }) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <main className={`container ${s.shop}`}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{dict.shop.crumb}</b>
      </nav>
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const [locale, dict, raw] = await Promise.all([getLocale(), getDictionary(), searchParams]);
  const params = normaliseShopParams(raw);
  const data = await getSearchResults(params, locale);
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };
  return <ShopResults data={data} params={params} locale={locale} t={dict.shop} labels={labels} />;
}

function ResultsSkeleton() {
  return (
    <div className={s.skeleton} aria-hidden="true">
      <div className={s.skHead} />
      <div className={s.body}>
        <div className={s.skAside} />
        <div className={s.grid}>{Array.from({ length: 8 }, (_, i) => <div key={i} className={s.skCard} />)}</div>
      </div>
    </div>
  );
}
