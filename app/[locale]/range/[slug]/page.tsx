import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import GiftCard from "@/components/ui/GiftCard";
import RangeForm from "@/components/range/RangeForm";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getRange } from "@/lib/api/catalog";
import { shopper } from "@/lib/api/shopper";
import { loadPay } from "@/lib/topup/server";
import { sanitizeRichHtml } from "@/lib/sanitize";
import { OG_IMAGE, SITE_NAME, SITE_URL, alternates, jsonLd, robotsMeta } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import { intlLocale } from "@/i18n/config";
import s from "@/components/direct/Direct.module.css";
import pdp from "@/components/pdp/Pdp.module.css";

type Params = Promise<{ locale: string; slug: string }>;

const nfFor = (locale: "en" | "ar") => new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 });

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ slug }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const data = await getRange(slug, who);
  if (!data) return { title: { absolute: `Not Found | ${SITE_NAME}` }, robots: { index: false } };
  const nf = nfFor(locale);
  const title = `${fmt(dict.range.product.metaTitle, { name: data.name })} | ${SITE_NAME}`;
  const description = fmt(dict.range.product.metaDescription, { name: data.name, min: nf.format(data.min), max: nf.format(data.max), currency: data.currency });
  const image = data.brand.image ?? OG_IMAGE;
  const path = `/range/${slug}`;
  return {
    title: { absolute: title },
    description,
    robots: robotsMeta(true),
    alternates: alternates(locale, path),
    openGraph: { title, description, url: `${SITE_URL}/${locale}${path}`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, images: [{ url: image, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** /[locale]/range/[slug]: type an amount inside the product's limits, see the exact price, pay, and get the code on the order page. */
/** Blocking on purpose: an unknown slug must answer a real 404 before the first byte, which needs the visitor's identity (see the product page). */
export const instant = false;

export default async function RangeProductPage({ params }: { params: Params }) {
  // real 404 status before the shell streams (see the card page)
  const [{ slug }, who] = await Promise.all([params, shopper()]);
  if (!(await getRange(slug, who))) notFound();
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
  const [{ slug }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const [data, pay] = await Promise.all([getRange(slug, who), loadPay(locale)]);
  if (!data) notFound();
  const t = dict.range;
  const nf = nfFor(locale);
  const about = sanitizeRichHtml(data.about, new URL(SITE_URL).host);
  const redeem = sanitizeRichHtml(data.redeem, new URL(SITE_URL).host);
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: t.crumb, item: `${SITE_URL}/${locale}/range` },
      { "@type": "ListItem", position: 3, name: data.name, item: `${SITE_URL}/${locale}/range/${slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <Link href={routes.range(locale)}>{t.product.crumbPicker}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b aria-current="page">{data.brand.name}</b>
      </nav>
      <header className={s.brandHead}>
        <span className={s.brandLogo}><span><GiftCard brandSlug={data.brand.slug} brandName={data.brand.name} categorySlug={data.brand.categorySlug} image={data.brand.image} seed={`range-${data.slug}`} priority /></span></span>
        <div>
          <h1>{data.name}</h1>
          <p>{fmt(t.product.subtitle, { min: nf.format(data.min), max: nf.format(data.max), currency: data.currency })}</p>
        </div>
      </header>
      <RangeForm product={data} pay={pay} locale={locale} t={t.product} />
      {about || redeem ? (
        <section className={s.card} style={{ marginTop: 16 }}>
          {about ? <div className={pdp.prose}><h2>{fmt(t.product.about, { name: data.brand.name })}</h2><div lang="en" dir="auto" dangerouslySetInnerHTML={{ __html: about }} /></div> : null}
          {redeem ? <div className={pdp.prose} style={{ marginTop: about ? 24 : 0 }}><h2>{t.product.howRedeem}</h2><div lang="en" dir="auto" dangerouslySetInnerHTML={{ __html: redeem }} /></div> : null}
        </section>
      ) : null}
    </>
  );
}

function Skeleton() {
  return (
    <div className={s.skel} aria-busy="true" aria-hidden="true">
      <span style={{ height: 104, maxWidth: 520 }} />
      <span style={{ height: 260 }} />
      <span style={{ height: 200 }} />
    </div>
  );
}
