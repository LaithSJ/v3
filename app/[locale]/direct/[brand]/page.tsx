import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import GiftCard from "@/components/ui/GiftCard";
import TopupForm from "@/components/direct/TopupForm";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getTopupBrand } from "@/lib/api/catalog";
import { shopper } from "@/lib/api/shopper";
import { loadPay } from "@/lib/topup/server";
import { OG_IMAGE, SITE_NAME, SITE_URL, alternates, jsonLd, robotsMeta } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import s from "@/components/direct/Direct.module.css";

type Params = Promise<{ locale: string; brand: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ brand }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const data = await getTopupBrand(brand, who);
  if (!data) return { title: { absolute: `Not Found | ${SITE_NAME}` }, robots: { index: false } };
  const name = data.brand.name;
  const title = `${fmt(dict.direct.brand.metaTitle, { name })} | ${SITE_NAME}`;
  const description = fmt(dict.direct.brand.metaDescription, { name });
  const image = data.brand.image ?? OG_IMAGE;
  const path = `/direct/${brand}`;
  return {
    title: { absolute: title },
    description,
    robots: robotsMeta(true),
    alternates: alternates(locale, path),
    openGraph: { title, description, url: `${SITE_URL}/${locale}${path}`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, images: [{ url: image, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** /[locale]/direct/[brand]: region, amount, account details, payment and a confirmation, for one brand that can be topped up now. */
/** Blocking on purpose: an unknown slug must answer a real 404 before the first byte, which needs the visitor's identity (see the product page). */
export const instant = false;

export default async function DirectBrandPage({ params }: { params: Params }) {
  // real 404 status before the shell streams (see the card page)
  const [{ brand }, who] = await Promise.all([params, shopper()]);
  if (!(await getTopupBrand(brand, who))) notFound();
  return (
    <div className={s.page}>
      <div className="container">
        <Suspense fallback={<Skeleton />}>
          <Loaded params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function Loaded({ params }: { params: Params }) {
  const [{ brand: slug }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const [data, pay] = await Promise.all([getTopupBrand(slug, who), loadPay(locale)]);
  if (!data) notFound();
  const t = dict.direct;
  const { brand } = data;
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: t.crumb, item: `${SITE_URL}/${locale}/direct` },
      { "@type": "ListItem", position: 3, name: brand.name, item: `${SITE_URL}/${locale}/direct/${slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <Link href={routes.direct(locale)}>{t.brand.crumbPicker}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b aria-current="page">{brand.name}</b>
      </nav>
      <header className={s.brandHead}>
        <span className={s.brandLogo}><span><GiftCard brandSlug={brand.slug} brandName={brand.name} categorySlug={brand.categorySlug} image={brand.image} seed={`direct-${brand.slug}`} priority /></span></span>
        <div>
          <h1>{fmt(t.brand.title, { name: brand.name })}</h1>
          <p>{t.brand.subtitle}</p>
        </div>
      </header>
      <TopupForm page={data} pay={pay} locale={locale} t={t.brand} />
    </>
  );
}

function Skeleton() {
  return (
    <div className={s.skel} aria-busy="true" aria-hidden="true">
      <span style={{ height: 76, maxWidth: 420 }} />
      <span style={{ height: 240 }} />
      <span style={{ height: 200 }} />
    </div>
  );
}
