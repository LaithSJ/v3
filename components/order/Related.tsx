import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import SectionHead from "@/components/home/SectionHead";
import { routes } from "@/lib/routes";
import type { Product } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import home from "@/components/home/Home.module.css";

/** "You might also like": the catalogue's current best sellers (real products, real prices), below an order. */
export default function Related({ products, locale, t, labels }: { products: Product[]; locale: Locale; t: Dictionary["order"]["related"]; labels: ProductLabels }) {
  if (!products.length) return null;
  return (
    <section className="section" aria-labelledby="order-related">
      <SectionHead id="order-related" eyebrow={t.eyebrow} title={t.title} link={{ href: routes.shop(locale), label: t.viewAll }} />
      <div className={home.pGrid}>
        {products.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
      </div>
    </section>
  );
}
