import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import SectionHead from "./SectionHead";
import { cardStyle } from "@/lib/card-art/style";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmt, fmtCount } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

export default function FeaturedBrands({ home, locale, t }: { home: Home; locale: Locale; t: Dictionary["brands"] }) {
  if (!home.featuredBrands.length) return null;
  const [before, after] = t.from.split("{price}");
  return (
    <section className="section container" aria-labelledby="brands-title">
      <SectionHead id="brands-title" eyebrow={t.eyebrow} title={t.title} sub={t.sub} link={{ href: routes.shop(locale), label: fmt(t.all, { n: home.stats.brands }) }} />
      <div className={`${s.brandGrid} rail`}>
        {home.featuredBrands.map((b) => (
          <Link key={b.slug} href={routes.brand(locale, b.categorySlug, b.slug)} className={s.brandTile} style={{ ["--bc" as string]: cardStyle(b.slug, b.name, b.categorySlug).swatch }}>
            <div className={s.btArt}><GiftCard brandSlug={b.slug} brandName={b.name} categorySlug={b.categorySlug} image={b.image} /></div>
            <div className={s.btTxt}>
              <h3>{b.name}</h3>
              <span className={s.btMeta}>
                {fmtCount(t.count, b.productCount, locale, formatCount(b.productCount, locale))}
                {b.fromPrice !== null ? before : null}
                {b.fromPrice !== null ? <Price usd={b.fromPrice} /> : null}
                {after ?? ""}
              </span>
              <span className={s.btFrom}><Icon name="zap" />{t.instant}</span>
            </div>
            <Icon name="chevron-right" className={`i-sm flip ${s.chevR}`} />
          </Link>
        ))}
      </div>
    </section>
  );
}
