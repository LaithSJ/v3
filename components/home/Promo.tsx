import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import { formatCount, formatCountPlus } from "@/lib/format";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const POS = [s.pv1, s.pv2, s.pv3, s.pv4];

export default function Promo({ promo, locale, t }: { promo: Home["promo"]; locale: Locale; t: Dictionary["promo"] }) {
  if (!promo) return null;
  return (
    <section className="section container" aria-labelledby="promo-title">
      <div className={s.promo}>
        <div className={s.floor} />
        <div className={s.promoCopy}>
          <div className="eyebrow">{t.eyebrow}</div>
          <h2 id="promo-title">{t.title}</h2>
          <p>{t.body}</p>
          <div className={s.promoStats}>
            <div><b>{formatCountPlus(promo.category.productCount, locale)}</b><span>{t.statProducts}</span></div>
            <div><b>{formatCount(promo.category.brandCount, locale)}</b><span>{t.statBrands}</span></div>
            <div><b>{t.statInstant}</b><span>{t.statInstantLabel}</span></div>
          </div>
          <Link href={routes.category(locale, promo.category.slug)} className="btn btn-light">{t.cta}<Icon name="arrow-right" className="flip" /></Link>
        </div>
        <div className={s.promoVis} aria-hidden="true">
          {promo.products.slice(0, 4).map((p, i) => (
            <div key={p.id} className={`${s.pv} ${POS[i]}`}>
              <GiftCard brandSlug={p.brand.slug} brandName={p.brand.name} categorySlug={p.category.slug} faceValue={p.faceValue} image={p.image} seed={p.slug} />
            </div>
          ))}
          <div className={s.chip}><Icon name="gamepad" /><span>{t.chip}</span></div>
        </div>
      </div>
    </section>
  );
}
