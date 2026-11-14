"use client";

import { useState, type ReactNode } from "react";
import s from "./Home.module.css";

/** Category tabs over server-rendered product grids. All grids are in the HTML; only one is shown. */
export default function BestSellerTabs({ tabs, label }: { tabs: { slug: string; name: string; grid: ReactNode }[]; label: string }) {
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
              id={`bs-tab-${t.slug}`}
              aria-controls={`bs-panel-${t.slug}`}
              aria-selected={sel === t.slug}
              className={`${s.tab} ${sel === t.slug ? s.tabSel : ""}`}
              onClick={() => setSel(t.slug)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((t) => (
        <div
          key={t.slug}
          id={`bs-panel-${t.slug}`}
          role="tabpanel"
          aria-labelledby={`bs-tab-${t.slug}`}
          className={`${s.pGrid} ${sel === t.slug && t.slug !== tabs[0].slug ? s.fade : ""}`}
          hidden={sel !== t.slug}
        >
          {t.grid}
        </div>
      ))}
    </>
  );
}
