import Link from "next/link";
import { routes } from "@/lib/routes";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import PaymentMarks from "@/components/ui/PaymentMarks";
import { formatCount, formatCountPlus } from "@/lib/format";
import { fmt } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const SLOTS = [s.s1, s.s2, s.s3, s.s4];

export default function Hero({ home, locale, dict, paymentMethods }: { home: Home; locale: Locale; dict: Dictionary; paymentMethods: { id: number; name: string }[] }) {
  const t = dict.hero;
  const cards = home.hero.products;
  // A staircase rising left to right: the best seller is the last step, in front and largest.
  const order = cards.length ? [...cards.slice(1, 4), cards[0]] : [];
  const deal = cards.find((p) => p.discountPercent) ?? cards[1];

  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <div className={`container ${s.heroGrid}`}>
        <div className={s.heroCopy}>
          <Link href={routes.direct(locale)} className={s.eyebrow}>
            <span className={s.pill}>{t.pill}</span>
            <span>{t.eyebrow}</span>
            <Icon name="arrow-right" className="flip" />
          </Link>
          <h1 id="hero-title">{t.titleStart} <em>{t.titleEm}</em></h1>
          <p className={s.lead}>{t.lead}</p>
          <div className={s.ctas}>
            <Link href="#categories" className="btn btn-primary">{t.cta1}<Icon name="arrow-right" className="flip" /></Link>
            <Link href="#bestsellers" className="btn btn-ghost">{t.cta2}</Link>
          </div>
          <div className={s.proof}>
            <div className={s.proofItem}><b>{formatCountPlus(home.stats.products, locale)}</b><span>{t.proofProducts}</span></div>
            <span className={s.proofSep} />
            <div className={s.proofItem}><b>{formatCount(home.stats.brands, locale)}</b><span>{t.proofBrands}</span></div>
            <span className={s.proofSep} />
            <div className={s.proofItem}><b><Icon name="zap" />{t.proofInstant}</b><span>{t.proofInstantLabel}</span></div>
          </div>
          <div className={s.payRow}>
            <span>{t.payWith}</span>
            <PaymentMarks methods={paymentMethods} />
          </div>
        </div>

        <div className={s.stage} aria-hidden="true">
          <div className={s.stageBg} />
          <div className={s.stageCards}>
            {order.map((p, i) => (
              <div key={p.id} className={`${s.sCard} ${SLOTS[i + (4 - order.length)]}`}>
                <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} />
              </div>
            ))}
          </div>
          {deal ? (
            <div className={`${s.floatUi} ${s.priceUi}`}>
              {deal.discountPercent ? <span className={s.tagOff}>{fmt(dict.product.off, { n: deal.discountPercent })}</span> : null}
              <span>{deal.brand.name}</span>
              <Price usd={deal.price} />
              {deal.priceBeforeDiscount ? <Price usd={deal.priceBeforeDiscount} as="s" /> : null}
            </div>
          ) : null}
          <div className={`${s.floatUi} ${s.instantUi}`}><i className={s.dot} />{t.instantDelivery}</div>
        </div>
      </div>
    </section>
  );
}
