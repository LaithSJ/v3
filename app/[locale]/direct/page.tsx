import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import Picker from "@/components/direct/Picker";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getTopupBrands } from "@/lib/api/catalog";
import { shopper } from "@/lib/api/shopper";
import { OG_IMAGE, SITE_NAME, SITE_URL, alternates, jsonLd } from "@/lib/seo";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/direct/Direct.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const title = `${dict.direct.metaTitle} | ${SITE_NAME}`;
  const description = dict.direct.metaDescription;
  return {
    title: { absolute: title },
    description,
    alternates: alternates(locale, "/direct"),
    openGraph: { title, description, url: `${SITE_URL}/${locale}/direct`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

/**
 * /[locale]/direct: the brand picker the "Direct Top-Up" link opens. The page text is static; the brands (and the "from" price, which
 * depends on who is asking) load inside <Suspense>.
 */
export default async function DirectPage() {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  const t = dict.direct;
  const crumbs = [
    { name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
    { name: t.crumb, item: `${SITE_URL}/${locale}/direct` },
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
          <Brands locale={locale} dict={dict} />
        </Suspense>
        <section className={s.how} aria-labelledby="how-title">
          <h2 id="how-title">{t.picker.howTitle}</h2>
          <ol className={s.howSteps}>
            {t.picker.steps.map((st) => <li key={st.t}><div><b>{st.t}</b><span>{st.s}</span></div></li>)}
          </ol>
          <p><Link href={routes.range(locale)} className="link-arrow"><span>{t.picker.rangeLink}</span><Icon name="arrow-right" className="i-sm flip" /></Link></p>
        </section>
      </div>
    </div>
  );
}

async function Brands({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.direct.picker;
  let brands;
  try {
    brands = (await getTopupBrands(await shopper())).brands;
  } catch {
    return (
      <div className={s.empty} role="alert">
        <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
        <b>{t.loadError}</b>
        <Link href={routes.direct(locale)} className="btn btn-ghost btn-sm">{t.retry}</Link>
      </div>
    );
  }
  if (!brands.length) {
    return (
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="zap" className="i-lg" /></span>
        <b>{t.emptyTitle}</b>
        <p>{t.emptyBody}</p>
        <Link href={routes.shop(locale)} className="btn btn-primary btn-sm">{t.emptyCta}</Link>
      </div>
    );
  }
  return <Picker brands={brands} locale={locale} t={t} />;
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
