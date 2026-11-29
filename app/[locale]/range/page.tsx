import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import GiftCard from "@/components/ui/GiftCard";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getRanges } from "@/lib/api/catalog";
import { shopper } from "@/lib/api/shopper";
import { cardStyle } from "@/lib/card-art/style";
import { OG_IMAGE, SITE_NAME, SITE_URL, alternates, jsonLd } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { formatPrice, USD } from "@/lib/format";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/direct/Direct.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const title = `${dict.range.metaTitle} | ${SITE_NAME}`;
  const description = dict.range.metaDescription;
  return {
    title: { absolute: title },
    description,
    alternates: alternates(locale, "/range"),
    openGraph: { title, description, url: `${SITE_URL}/${locale}/range`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

/** /[locale]/range: the open-amount products. The text is static; the products (and the "from" price, which depends on who asks) load inside <Suspense>. */
export default async function RangePage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.range;
  const crumbs = [
    { name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
    { name: t.crumb, item: `${SITE_URL}/${locale}/range` },
  ];
  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })) };

  return (
    <div className={s.page}>
      <div className="container">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
          <Icon name="chevron-right" className="i-xs flip" />
          <b aria-current="page">{t.crumb}</b>
        </nav>
        <header className={s.hero}>
          <div className="eyebrow">{t.picker.eyebrow}</div>
          <h1>{t.picker.title}</h1>
          <p>{t.picker.subtitle}</p>
          <ul className={s.trustRow}>
            {t.picker.trust.map((x, i) => <li key={x}><Icon name={(["zap", "lock", "headset"] as const)[i]} className="i-sm" />{x}</li>)}
          </ul>
        </header>
        <Suspense fallback={<Skeleton />}>
          <Products locale={locale} dict={dict} />
        </Suspense>
        <section className={s.how} aria-labelledby="how-title">
          <h2 id="how-title">{t.picker.howTitle}</h2>
          <ol className={s.howSteps}>
            {t.picker.steps.map((st) => <li key={st.t}><div><b>{st.t}</b><span>{st.s}</span></div></li>)}
          </ol>
          <p><Link href={routes.direct(locale)} className="link-arrow"><span>{t.picker.directLink}</span><Icon name="arrow-right" className="i-sm flip" /></Link></p>
        </section>
      </div>
    </div>
  );
}

async function Products({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.range.picker;
  let items;
  try {
    items = (await getRanges(await shopper())).items;
  } catch {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.range(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  if (!items.length) {
    return (
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="card" className="i-lg" /></span>
        <b>{t.emptyTitle}</b>
        <p>{t.emptyBody}</p>
        <Link href={routes.shop(locale)} className="btn btn-primary btn-sm">{t.emptyCta}</Link>
      </div>
    );
  }
  const nf = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 });
  return (
    <ul className={s.grid} style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {items.map((p) => (
        <li key={p.slug} style={{ display: "contents" }}>
          <Link href={routes.rangeProduct(locale, p.slug)} className={s.tile} style={{ ["--tint" as string]: cardStyle(p.brand.slug, p.brand.name, p.brand.categorySlug).accent }}>
            <span className={s.tileArt}>
              <span><GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.brand.categorySlug} image={p.brand.image} seed={`range-${p.slug}`} /></span>
            </span>
            <span className={s.tileBody}>
              <b>{p.brand.name}</b>
              <span className={s.tileMeta}>
                <span dir="ltr">{fmt(t.limits, { currency: p.currency, min: nf.format(p.min), max: nf.format(p.max) })}</span>
                <span>{fmt(t.from, { price: formatPrice(p.fromPrice, USD, locale) })}</span>
              </span>
            </span>
            <span className={s.tileGo}>
              {t.cta}
              <span><Icon name="arrow-right" className="i-sm flip" /></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Skeleton() {
  return (
    <div className={s.skel} aria-busy="true" aria-hidden="true" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))" }}>
      <span style={{ height: 250 }} />
      <span style={{ height: 250 }} />
      <span style={{ height: 250 }} />
    </div>
  );
}
