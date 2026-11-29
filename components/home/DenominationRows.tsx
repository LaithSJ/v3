import ProductCard, { regionLabel, type ProductLabels } from "@/components/ui/ProductCard";
import SectionHead from "./SectionHead";
import RowScroller from "./RowScroller";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./DenominationRows.module.css";

type Section = Home["denominationSections"][number];

/**
 * Rows of denominations (API: denominationSections): per brand (cheapest first), per region and per
 * budget band (best sellers first). Each is a scrolling row of product cards with a "view all" link.
 */
export default function DenominationRows({
  sections, locale, t, regions, labels,
}: { sections: Section[]; locale: Locale; t: Dictionary["denomRows"]; regions: Dictionary["regions"]; labels: ProductLabels }) {
  if (!sections.length) return null;
  const usd = (n: number) => formatPrice(n, USD, locale, true);
  // A kind's group label ("By region", "By budget") appears on its first row only; a brand row is labelled with its category.
  const seen = new Set<string>();
  return (
    <>
      {sections.map((sec) => {
        if (!sec.products.length) return null;
        let eyebrow = "", title = "", href = routes.shop(locale);
        if (sec.kind === "brand" && sec.brand) {
          eyebrow = sec.products[0]?.category.name ?? "";
          title = fmt(t.brandTitle, { brand: sec.name ?? sec.brand.name });
          href = routes.brand(locale, sec.brand.categorySlug, sec.brand.slug);
        } else if (sec.kind === "region" && sec.region) {
          eyebrow = seen.has("region") ? "" : t.regionEyebrow;
          title = fmt(t.regionTitle, { region: regionLabel(sec.region, regions) ?? sec.region });
          href = routes.shop(locale, { region: sec.region });
        } else if (sec.kind === "budget" && sec.min !== null) {
          eyebrow = seen.has("budget") ? "" : t.budgetEyebrow;
          title = sec.min <= 0 && sec.max !== null ? fmt(t.budgetUnder, { max: usd(sec.max) })
            : sec.max === null ? fmt(t.budgetFrom, { min: usd(sec.min) })
            : fmt(t.budgetBetween, { min: usd(sec.min), max: usd(sec.max) });
          href = routes.shop(locale, { price: `${sec.min}-${sec.max ?? ""}` });
        } else {
          return null;
        }
        seen.add(sec.kind);
        const id = `dr-${sec.key}`;
        return (
          <section key={sec.key} className={`section container ${s.row}`} aria-labelledby={id}>
            <SectionHead id={id} eyebrow={eyebrow} title={title} link={{ href, label: t.viewAll }} />
            <RowScroller prev={t.prev} next={t.next}>
              {sec.products.map((p) => (
                <div key={p.id} className={s.item}><ProductCard product={p} locale={locale} t={labels} /></div>
              ))}
            </RowScroller>
          </section>
        );
      })}
    </>
  );
}
