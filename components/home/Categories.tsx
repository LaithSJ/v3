import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import SectionHead from "./SectionHead";
import { categoryIcon } from "@/lib/category-icon";
import { routes } from "@/lib/routes";
import { formatCount } from "@/lib/format";
import { fmtCount } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

export default function Categories({ categories, locale, t }: { categories: Home["categories"]; locale: Locale; t: Dictionary["categories"] }) {
  if (!categories.length) return null;
  // 1-6 tiles fill one row; more than 6 wrap into rows of 4.
  const cols = categories.length > 6 ? 4 : Math.max(categories.length, 3);
  return (
    <section className="section container" id="categories" aria-labelledby="cat-title">
      <SectionHead id="cat-title" eyebrow={t.eyebrow} title={t.title} link={{ href: routes.shop(locale), label: t.all }} />
      <div className={`${s.catGrid} ${categories.length <= 4 || categories.length > 6 ? s.catGrid4 : ""} rail`} style={{ "--cols": cols } as React.CSSProperties}>
        {categories.map((c) => (
          <Link key={c.slug} href={routes.category(locale, c.slug)} className={s.catTile}>
            <div className={s.catVis}>
              <span className={s.catIc}><Icon name={categoryIcon(c.slug)} /></span>
              {c.brands.slice(0, 2).map((b, i) => (
                <div key={b.slug} className={i === 0 ? s.m1 : s.m2}>
                  <GiftCard brandSlug={b.slug} brandName={b.name} categorySlug={c.slug} image={b.image} />
                </div>
              ))}
            </div>
            <div className={s.catBody}>
              <div><h3>{c.name}</h3><span>{fmtCount(t.products, c.productCount, locale, formatCount(c.productCount, locale))}</span></div>
              <span className={s.go}><Icon name="arrow-right" className="flip" /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
