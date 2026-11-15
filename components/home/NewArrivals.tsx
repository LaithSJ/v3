import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import SectionHead from "./SectionHead";
import { routes } from "@/lib/routes";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/** The newest products in the catalogue, one per brand (API: newArrivals). */
export default function NewArrivals({ products, locale, t, labels }: { products: Home["newArrivals"]["products"]; locale: Locale; t: Dictionary["newArrivals"]; labels: ProductLabels }) {
  if (!products.length) return null;
  return (
    <section className="section container" id="new" aria-labelledby="new-title">
      <SectionHead id="new-title" eyebrow={t.eyebrow} title={t.title} link={{ href: routes.shop(locale, { sort: "newest" }), label: t.viewAll }} />
      <div className={s.pGrid}>
        {products.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
      </div>
    </section>
  );
}
