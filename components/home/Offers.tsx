import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import { AddToCartButton } from "@/components/ui/ProductActions";
import { regionLabel, toCartProduct, type ProductLabels } from "@/components/ui/ProductCard";
import Countdown from "./Countdown";
import SectionHead from "./SectionHead";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/** Only rendered while real discounts are running; otherwise the homepage simply has no offers section. */
export default function Offers({ offers, locale, t, labels }: { offers: Home["offers"]; locale: Locale; t: Dictionary["offers"]; labels: ProductLabels }) {
  const deals = offers.products.filter((p) => p.discountPercent);
  if (!deals.length) return null;
  return (
    <section className="section container" id="offers" aria-labelledby="offers-title">
      <SectionHead id="offers-title" eyebrow={t.eyebrow} title={t.title} link={{ href: routes.shop(locale, { sort: "discount" }), label: t.all }} />
      <div className={s.offers}>
        <div className={s.campaign}>
          <div>
            <span className={s.kicker}><Icon name="zap" />{t.kicker}</span>
            <h3>{t.campaignTitle}</h3>
            <p>{t.campaignBody}</p>
            {offers.endsAt ? <Countdown endsAt={offers.endsAt} labels={{ label: t.endsIn, days: t.days, hrs: t.hrs, min: t.min, sec: t.sec }} /> : null}
          </div>
          <div className={s.campaignCards} aria-hidden="true">
            {deals.slice(0, 2).map((p, i) => (
              <div key={p.id} className={`${s.cc} ${i ? s.cc2 : s.cc1}`}>
                <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} seed={p.slug} />
              </div>
            ))}
          </div>
          <Link href={routes.shop(locale, { sort: "discount" })} className="btn">{t.cta}<Icon name="arrow-right" className="flip" /></Link>
        </div>
        <div className={s.dealGrid}>
          {deals.map((p) => {
            const region = regionLabel(p.region, labels.regions);
            return (
              <article key={p.id} className={s.deal}>
                <div className={s.dealArt}>
                  <span className="pc-badge">{fmt(labels.product.off, { n: p.discountPercent! })}</span>
                  <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} seed={p.slug} />
                </div>
                <div>
                  {region ? <div className="pc-meta"><span className="region"><Icon name="globe" />{region}</span></div> : null}
                  <h3 className="pc-name"><Link href={routes.product(locale, p.slug)}>{p.name}</Link></h3>
                  <div className="price"><Price usd={p.price} as="b" />{p.priceBeforeDiscount ? <Price usd={p.priceBeforeDiscount} as="s" /> : null}</div>
                  <AddToCartButton product={toCartProduct(p)} labels={{ add: labels.product.addToCart, added: labels.product.added, addedTitle: labels.cart.addedTitle, viewCart: labels.cart.viewCart }} />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
