"use client";

import { useState, type ReactNode } from "react";
import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import type { Product } from "@/lib/api/schemas";
import type { Locale } from "@/i18n/config";
import s from "./Home.module.css";

type Tab = { slug: string; name: string };

/**
 * Tabs over product grids (categories, brands). The first grid is server-rendered into the HTML; the
 * others are drawn from product data only when picked, which keeps the initial page light.
 */
export default function BestSellerTabs({
  tabs, first, rest, locale, labels, label, id = "bs",
}: { tabs: Tab[]; first: ReactNode; rest: Record<string, Product[]>; locale: Locale; labels: ProductLabels; label: string; id?: string }) {
  const [sel, setSel] = useState(tabs[0]?.slug);
  return (
    <>
      <div className={s.bsBar}>
        <div className={`${s.tabs} rail`} role="tablist" aria-label={label}>
          {tabs.map((t) => (
            <button
              key={t.slug}
              type="button"
              role="tab"
              id={`${id}-tab-${t.slug}`}
              aria-controls={`${id}-panel`}
              aria-selected={sel === t.slug}
              className={`${s.tab} ${sel === t.slug ? s.tabSel : ""}`}
              onClick={() => setSel(t.slug)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${sel}`} key={sel} className={`${s.pGrid} ${sel !== tabs[0]?.slug ? s.fade : ""}`}>
        {sel === tabs[0]?.slug ? first : (rest[sel ?? ""] ?? []).map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
      </div>
    </>
  );
}
