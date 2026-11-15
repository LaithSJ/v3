import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import SectionHead from "./SectionHead";
import { routes } from "@/lib/routes";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

/** Best sellers with region GLOBAL, at most two per brand (API globalCards). */
export default function GlobalCards({ products, locale, t, labels }: { products: Home["globalCards"]["products"]; locale: Locale; t: Dictionary["globalCards"]; labels: ProductLabels }) {
  if (products.length < 4) return null;
  return (
    <section className="section container" id="global" aria-labelledby="global-title">
      <SectionHead id="global-title" eyebrow={t.eyebrow} title={t.title} sub={t.sub} link={{ href: routes.shop(locale, { region: "GLOBAL" }), label: t.viewAll }} />
      <div className={s.pGrid}>
        {products.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
      </div>
    </section>
  );
}
