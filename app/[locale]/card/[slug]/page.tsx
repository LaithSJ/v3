import { shopper } from "@/lib/api/shopper";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import PaymentMarks from "@/components/ui/PaymentMarks";
import Price from "@/components/ui/Price";
import ProductCard, { regionLabel, type ProductLabels } from "@/components/ui/ProductCard";
import Gallery from "@/components/pdp/Gallery";
import DenomList from "@/components/pdp/DenomList";
import { StockBadge, StockScope } from "@/components/pdp/StockScope";
import { KeepScrollLink, RestoreScroll } from "@/components/pdp/KeepScroll";
import BuyBox, { Tools } from "@/components/pdp/BuyBox";
import DetailTabs from "@/components/pdp/DetailTabs";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { getHome, getNavigation, getProduct } from "@/lib/api/catalog";
import { cardFace, cardStyle } from "@/lib/card-art/style";
import { sanitizeRichHtml } from "@/lib/sanitize";
import { OG_IMAGE, SITE_NAME, SITE_URL, alternates, jsonLd, robotsMeta } from "@/lib/seo";
import { routes } from "@/lib/routes";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { ProductPage } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "@/components/pdp/Pdp.module.css";

type Params = Promise<{ locale: string; slug: string }>;

/**
 * Deliberately a blocking route: whether the product exists (404) must be known before the first byte, or a missing product would
 * answer 200 with a "not found" page (a soft 404, which hurts SEO). The visitor's identity (prices, country) is only known at request
 * time, so the check cannot be part of an instant shell. The product itself is cached, so the wait is short.
 */
export const instant = false;

/** Prerender the current best sellers; every other product renders on its first visit and is cached (ISR). */
export async function generateStaticParams() {
  try {
    const home = await getHome({ token: "", country: "" }); // build time: no visitor, so an empty Authorization
    const slugs = new Set(home.bestSellers.tabs.flatMap((t) => t.products.map((p) => p.slug)));
    return [...slugs].map((slug) => ({ slug }));
  } catch {
    return [];
  }
}

const typeOf = (unit: string | undefined) =>
  !unit || /^[A-Z]{3}$/.test(unit) ? (["DAY", "WEEK", "MONTH", "YEAR"].includes(unit ?? "") ? "subscription" : "gift") : "game";

/** Same rules as the current site: the product's own SEO fields, else "{name} | Egiftly". */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [{ slug }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const data = await getProduct(slug, locale, who);
  if (!data) return { title: { absolute: "Not Found | Egiftly" }, robots: { index: false } };
  const p = data.product;
  const title = data.seo.title ?? `${p.name} | Egiftly`;
  const description = data.seo.description ?? fmt(dict.pdp.metaDescription, { name: p.name, price: `${p.price}$` });
  const image = data.seo.image ?? p.image ?? OG_IMAGE;
  const path = `/card/${slug}`;
  return {
    title: { absolute: title },
    description,
    ...(data.seo.keywords ? { keywords: data.seo.keywords } : {}),
    robots: robotsMeta(true),
    alternates: alternates(locale, path),
    openGraph: { title, description, url: `${SITE_URL}/${locale}${path}`, type: "website", locale: dict.meta.ogLocale, siteName: SITE_NAME, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function CardPage({ params }: { params: Params }) {
  // Decide 404 BEFORE the shell is sent: notFound() inside <Suspense> arrives after a 200 has gone out (a soft 404).
  // getProduct is cached, so the Product component below reads the same copy.
  const [{ slug }, locale, who] = await Promise.all([params, getLocale(), shopper()]);
  if (!(await getProduct(slug, locale, who))) notFound();
  return (
    <div className={`container ${s.page}`}>
      <Suspense fallback={<Skeleton />}>
        <Product params={params} />
      </Suspense>
    </div>
  );
}

async function Product({ params }: { params: Params }) {
  const [{ slug }, locale, dict, who] = await Promise.all([params, getLocale(), getDictionary(), shopper()]);
  const [data, nav] = await Promise.all([getProduct(slug, locale, who), getNavigation(who)]);
  if (!data) notFound();

  const t = dict.pdp;
  const p = data.product;
  const style = cardStyle(p.brand.slug, p.brand.name, p.category.slug);
  const face = cardFace(p.faceValue, style).value;
  const kind = typeOf(p.faceValue?.unit);
  const region = regionLabel(p.region, dict.regions);
  const nf = new Intl.NumberFormat(intlLocale(locale));
  const labels: ProductLabels = {
    product: dict.product,
    cart: { addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, wishlistSignIn: dict.cart.wishlistSignIn },
    regions: dict.regions,
  };
  const url = `${SITE_URL}${routes.product(locale, slug)}`;

  return (
    <>
      <RestoreScroll />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(data, locale, dict, url)) }} />

      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{dict.meta.homeCrumb}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <Link href={routes.category(locale, p.category.slug)}>{p.category.name}</Link>
        <Icon name="chevron-right" className={`i-xs flip ${s.hideM}`} />
        <Link href={routes.brand(locale, data.brand.categorySlug, data.brand.slug)} className={s.hideM}>{data.brand.name}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{p.name}</b>
      </nav>

      <div className={s.pdp}>
        <Gallery product={p} t={t} accent={style.swatch} />

        <StockScope>
        <div className={s.buy}>
          <div className={s.top}>
            <div className={s.brandRow}>
              <Link href={routes.brand(locale, data.brand.categorySlug, data.brand.slug)} className={s.brandChip}>
                <span className={s.sw} style={{ background: style.background }} />{data.brand.name}
              </Link>
              <span className={s.dot} />
              <span>{p.category.name}</span>
              <span className={s.dot} />
              <span>{t.kinds[kind]}</span>
            </div>
            <Tools t={t} signIn={dict.cart.wishlistSignIn} name={p.name} productId={p.id} />
          </div>

          <h1 className={s.title}>{p.name}<StockBadge label={t.outOfStock} /></h1>

          {data.regions.length ? (
            <div className={s.sec}>
              <div className={s.label}>
                <span>{t.region}</span>
                <details className={s.help}>
                  <summary><Icon name="info" className="i-xs" />{t.regionHelp}</summary>
                  <ol>{t.regionSteps.map((step) => <li key={step}>{step}</li>)}</ol>
                </details>
              </div>
              <RegionPicker regions={data.regions} current={p.region} locale={locale} dict={dict} />
              <p className={`${s.regNote} ${p.region === "GLOBAL" ? s.regOk : ""}`}>
                <Icon name={p.region === "GLOBAL" ? "globe" : "info"} className="i-sm" />
                {p.region === "GLOBAL" ? t.regionGlobal : region ? fmt(t.regionNote, { region }) : t.regionNone}
              </p>
            </div>
          ) : null}

          {data.amounts.length > 1 ? (
            <div className={s.sec}>
              <div className={s.label}><span>{t.amount}</span><span className={s.aside}>{fmtCount(t.options, data.amounts.length, locale, nf.format(data.amounts.length))}</span></div>
              <DenomList
                label={t.amount}
                items={[...data.amounts]
                  .sort((x, y) => (x.faceValue?.amount ?? x.price) - (y.faceValue?.amount ?? y.price))
                  .map((a) => ({
                    id: a.id,
                    href: routes.product(locale, a.slug),
                    value: cardFace(a.faceValue, cardStyle(a.brand.slug, a.brand.name, a.category.slug)).value || a.name,
                    name: a.name,
                    usd: a.price,
                    off: a.discountPercent || null,
                    on: a.id === p.id,
                  }))}
              />
            </div>
          ) : null}

          <BuyBox product={p} qtyLimit={data.qtyLimit} t={t} labels={{ addedTitle: dict.cart.addedTitle, viewCart: dict.cart.viewCart, off: dict.product.off }} />

          <ul className={s.promise}>
            {t.promise.map((pr, i) => (
              <li key={pr.t}><span className={s.prIc}><Icon name={(["zap", "lock", "headset"] as const)[i]} /></span><div><b>{pr.t}</b><span>{pr.s}</span></div></li>
            ))}
          </ul>
          <div className={s.payRow}><span>{t.payWith}</span><PaymentMarks methods={nav.paymentMethods} /></div>

          <details className={s.redeemBox}>
            <summary><Icon name="key" className="i-sm" />{t.tabs.redeem}<Icon name="chevron-down" className={`i-sm ${s.rbChev}`} /></summary>
            <div className={s.rbBody}><Redeem html={data.redeem} t={t} /></div>
          </details>
        </div>
        </StockScope>
      </div>

      <DetailTabs
        tabs={[
          { key: "desc", label: t.tabs.desc, panel: <Description data={data} dict={dict} region={region} kind={t.kinds[kind]} face={face} /> },
          { key: "redeem", label: t.tabs.redeem, panel: <Redeem html={data.redeem} t={t} /> },
          { key: "region", label: t.tabs.region, panel: <Regions data={data} locale={locale} dict={dict} /> },
        ]}
      />

      {data.related.length ? (
        <section className="section" aria-labelledby="rel-title">
          <div className="sec-head">
            <div>
              <div className="eyebrow">{t.relatedEyebrow}</div>
              <h2 className="sec-title" id="rel-title">{fmt(t.related, { category: p.category.name })}</h2>
            </div>
            <Link href={routes.category(locale, p.category.slug)} className="link-arrow"><span>{t.viewAll}</span><Icon name="arrow-right" className="i-sm flip" /></Link>
          </div>
          <div className={s.related}>
            {data.related.slice(0, 4).map((r) => <ProductCard key={r.id} product={r} locale={locale} t={labels} />)}
          </div>
        </section>
      ) : null}
    </>
  );
}

const REGIONS_SHOWN = 8;

/**
 * Region choices as links to the sibling product. The first 8 (and the current one) show; the
 * rest open from "+N more" (a <details>, so it works without JavaScript and stays crawlable).
 */
function RegionPicker({ regions, current, locale, dict }: { regions: ProductPage["regions"]; current: string | null; locale: Locale; dict: Dictionary }) {
  const t = dict.pdp;
  const chip = (r: ProductPage["regions"][number]) => {
    const on = r.code === current;
    return (
      <KeepScrollLink key={r.code ?? "none"} href={routes.product(locale, r.slug)} role="radio" aria-checked={on} className={`${s.regChip} ${on ? s.regOn : ""}`}>
        <span className={s.code}>{r.code === "GLOBAL" ? <Icon name="globe" className="i-xs" /> : (r.code ?? "–")}</span>
        {r.code ? regionLabel(r.code, dict.regions) : t.noRegion}
      </KeepScrollLink>
    );
  };
  const first = regions.filter((r, i) => i < REGIONS_SHOWN || r.code === current);
  const rest = regions.filter((r) => !first.includes(r));
  return (
    <div role="radiogroup" aria-label={t.region}>
      <div className={s.regions}>{first.map(chip)}</div>
      {rest.length ? (
        <details className={s.moreRegions}>
          <summary><Icon name="plus" className="i-xs" />{fmt(t.moreRegions, { n: rest.length })}</summary>
          <div className={s.regions}>{rest.map(chip)}</div>
        </details>
      ) : null}
    </div>
  );
}

/** A USD price in the visitor's currency (client component, so currency switching works). */
function PriceText({ usd }: { usd: number }) {
  return <Price usd={usd} className={s.dPrice} />;
}

function Description({ data, dict, region, kind, face }: { data: ProductPage; dict: Dictionary; region: string | null; kind: string; face: string }) {
  const t = dict.pdp;
  const about = sanitizeRichHtml(data.about);
  const facts: [string, string][] = [
    [t.fact.brand, data.brand.name],
    [t.fact.category, data.product.category.name],
    [t.fact.region, region ?? t.noRegion],
    ...(face ? ([[t.fact.value, face]] as [string, string][]) : []),
    [t.fact.type, kind],
    [t.fact.delivery, t.fact.deliveryValue],
  ];
  return (
    <div className={s.descGrid}>
      <div className={s.prose}>
        <h2>{fmt(t.about, { brand: data.brand.name })}</h2>
        {about ? <div lang="en" dir="auto" dangerouslySetInnerHTML={{ __html: about }} /> : <p>{data.product.name}</p>}
      </div>
      <dl className={s.facts}>
        <div className={s.factsHead}>{t.facts}</div>
        {facts.map(([k, v]) => (
          <div key={k} className={s.fact}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}

function Redeem({ html, t }: { html: string | null; t: Dictionary["pdp"] }) {
  const clean = sanitizeRichHtml(html);
  return clean ? (
    <div className={s.prose}><div lang="en" dir="auto" dangerouslySetInnerHTML={{ __html: clean }} /></div>
  ) : (
    <ol className={s.steps}>
      {t.redeemFallback.map((step, i) => <li key={step}><span className={s.stepN}>{i + 1}</span><p>{step}</p></li>)}
    </ol>
  );
}

function Regions({ data, locale, dict }: { data: ProductPage; locale: Locale; dict: Dictionary }) {
  const t = dict.pdp;
  const nf = new Intl.NumberFormat(intlLocale(locale));
  return (
    <div>
      <h2 className={s.panelTitle}>{fmt(t.regionsTitle, { brand: data.brand.name })}</h2>
      <p className={s.panelSub}>{t.regionsNote}</p>
      <ul className={s.regTable}>
        {data.regions.map((r) => {
          const on = r.code === data.product.region;
          return (
            <li key={r.code ?? "none"} className={on ? s.regRowOn : ""}>
              <Link href={routes.product(locale, r.slug)}>
                <span className={s.code}>{r.code === "GLOBAL" ? <Icon name="globe" className="i-xs" /> : (r.code ?? "–")}</span>
                <b>{r.code ? regionLabel(r.code, dict.regions) : t.noRegion}</b>
                <span className={s.muted}>{fmtCount(t.cards, r.count, locale, nf.format(r.count))}</span>
                {on ? <span className={s.thisCard}>{t.thisCard}</span> : <Icon name="arrow-right" className="i-sm flip" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function structuredData(data: ProductPage, locale: Locale, dict: Dictionary, url: string) {
  const p = data.product;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      ...(data.seo.image ?? p.image ? { image: data.seo.image ?? p.image } : {}),
      description: (data.seo.description ?? sanitizeRichHtml(data.about).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 500) || p.name,
      sku: String(p.id),
      category: p.category.name,
      brand: { "@type": "Brand", name: data.brand.name },
      offers: {
        "@type": "Offer",
        url,
        price: p.price.toFixed(2),
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: dict.meta.homeCrumb, item: `${SITE_URL}/${locale}` },
        { "@type": "ListItem", position: 2, name: p.category.name, item: `${SITE_URL}${routes.category(locale, p.category.slug)}` },
        { "@type": "ListItem", position: 3, name: p.name, item: url },
      ],
    },
  ];
}

function Skeleton() {
  return (
    <div className={s.skeleton} aria-hidden="true">
      <div className={s.skCrumbs} />
      <div className={s.pdp}>
        <div className={s.skStage} />
        <div className={s.skBuy}><i /><i /><i /><i /></div>
      </div>
    </div>
  );
}
