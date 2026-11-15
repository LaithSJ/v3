"use client";

import { useState, type ReactNode } from "react";
import s from "./Pdp.module.css";

/** Tabs over server-rendered panels. Every panel stays in the HTML (hidden), so all text is indexable. */
export default function DetailTabs({ tabs }: { tabs: { key: string; label: string; panel: ReactNode }[] }) {
  const [sel, setSel] = useState(tabs[0]?.key);
  return (
    <section className={s.details} id="details">
      <div className={s.dTabs} role="tablist">
        {tabs.map((tab) => (
          <button key={tab.key} type="button" role="tab" id={`dt-${tab.key}`} aria-controls={`dp-${tab.key}`} aria-selected={sel === tab.key} className={`${s.dTab} ${sel === tab.key ? s.dTabOn : ""}`} onClick={() => setSel(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.key} id={`dp-${tab.key}`} role="tabpanel" aria-labelledby={`dt-${tab.key}`} hidden={sel !== tab.key} className={s.dPanel}>
          {tab.panel}
        </div>
      ))}
    </section>
  );
}
