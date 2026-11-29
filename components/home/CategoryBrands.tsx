import Link from "next/link";
import GiftCard from "@/components/ui/GiftCard";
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

type Row = Home["categoryBrands"][number];

/** One "Top {category} brands" row: the category's best-selling brands as cards (API categoryBrands). */
export default function CategoryBrands({ row, locale, t }: { row: Row | undefined; locale: Locale; t: Dictionary["categoryBrands"] }) {
  if (!row || !row.brands.length) return null;
  const { category } = row;
  const id = `cb-${category.slug}`;
  const [before, after] = t.from.split("{price}");
  return (
    <section className="section container" id={id} aria-labelledby={`${id}-title`}>
      <SectionHead
        id={`${id}-title`}
        eyebrow={t.eyebrow}
        title={fmt(t.title, { category: category.name })}
        link={{ href: routes.category(locale, category.slug), label: fmt(t.all, { n: formatCount(category.brandCount, locale) }) }}
      />
      <div className={`${s.cbGrid} ${row.brands.length <= 4 ? s.cbGrid4 : ""} rail`}>
        {row.brands.map((b) => (
          <Link
            key={b.slug}
            href={routes.brand(locale, b.categorySlug, b.slug)}
            className={s.cbCard}
            style={{ ["--bc" as string]: cardStyle(b.slug, b.name, b.categorySlug).swatch }}
          >
            <div className={s.cbArt}><GiftCard brandSlug={b.slug} brandName={b.name} categorySlug={b.categorySlug} image={b.image} /></div>
            <h3>{b.name}</h3>
            <span className={s.cbMeta}>
              {fmtCount(t.count, b.productCount, locale, formatCount(b.productCount, locale))}
              {b.fromPrice !== null ? <>{before}<Price usd={b.fromPrice} />{after ?? ""}</> : null}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
