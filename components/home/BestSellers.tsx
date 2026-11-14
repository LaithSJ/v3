import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import BestSellerTabs from "./BestSellerTabs";
import SectionHead from "./SectionHead";
import { routes } from "@/lib/routes";
import type { Home } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export default function BestSellers({ home, locale, dict, labels }: { home: Home; locale: Locale; dict: Dictionary; labels: ProductLabels }) {
  const tabs = home.bestSellers.tabs.filter((t) => t.products.length);
  if (!tabs.length) return null;
  const t = dict.bestSellers;
  return (
    <section className="section container" id="bestsellers" aria-labelledby="bs-title">
      <SectionHead id="bs-title" eyebrow={t.eyebrow} title={t.title} link={{ href: routes.shop(locale, { sort: "best-selling" }), label: t.viewAll }} />
      <BestSellerTabs
        label={t.title}
        locale={locale}
        labels={labels}
        tabs={tabs.map((tab) => ({ slug: tab.slug, name: tab.name ?? t.all }))}
        first={tabs[0].products.map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
        rest={Object.fromEntries(tabs.slice(1).map((tab) => [tab.slug, tab.products]))}
      />
    </section>
  );
}
