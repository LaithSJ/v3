import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import BestSellerTabs from "./BestSellerTabs";
import SectionHead from "./SectionHead";
import { routes } from "@/lib/routes";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** "Top brands, every value": a tab per best-selling brand, its cards from cheapest up (API brandValues). */
export default function BrandValues({ tabs, locale, t, labels }: { tabs: Home["brandValues"]["tabs"]; locale: Locale; t: Dictionary["brandValues"]; labels: ProductLabels }) {
  if (!tabs.length) return null;
  return (
    <section className="section container" id="brand-values" aria-labelledby="bv-title">
      <SectionHead
        id="bv-title"
        eyebrow={t.eyebrow}
        title={t.title}
        sub={t.sub}
        link={{ href: routes.shop(locale), label: t.viewAll }}
      />
      <BestSellerTabs
        id="bv"
        label={t.title}
        locale={locale}
        labels={labels}
        tabs={tabs.map((tab) => ({ slug: tab.brand.slug, name: tab.brand.name }))}
        first={tabs[0].products.map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
        rest={Object.fromEntries(tabs.slice(1).map((tab) => [tab.brand.slug, tab.products]))}
      />
    </section>
  );
}
