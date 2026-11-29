"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/ui/Icon";
import Price from "@/components/ui/Price";
import s from "./Pdp.module.css";

export type DenomItem = { id: number; href: string; value: string; name: string; usd: number; off: number | null; on: boolean };

/** More amounts than this are split into range tabs (about a third each) so the list stays short. */
const TAB_FROM = 9;
const GROUPS = 3;

/**
 * The amount picker: one row per amount (value left, the price you pay right). A long list is split into range tabs named by
 * their first and last value; the tab holding the current product opens first. Rows are links (each amount is its own product page).
 */
export default function DenomList({ items, label }: { items: DenomItem[]; label: string }) {
  const size = Math.ceil(items.length / GROUPS);
  const tabs = items.length > TAB_FROM ? Array.from({ length: GROUPS }, (_, g) => items.slice(g * size, (g + 1) * size)).filter((g) => g.length) : [items];
  const current = Math.max(0, tabs.findIndex((g) => g.some((i) => i.on)));
  const [tab, setTab] = useState(current);
  const rows = tabs[Math.min(tab, tabs.length - 1)];
  return (
    <>
      {tabs.length > 1 ? (
        <div className={s.dRanges} role="tablist" aria-label={label}>
          {tabs.map((g, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === tab} className={`${s.dRange} ${i === tab ? s.dRangeOn : ""}`} onClick={() => setTab(i)}>
              <bdi>{g[0].value}{g.length > 1 ? `–${g[g.length - 1].value}` : ""}</bdi>
            </button>
          ))}
        </div>
      ) : null}
      <div className={s.dRows} role="radiogroup" aria-label={label}>
        {rows.map((a) => (
          <Link key={a.id} href={a.href} role="radio" aria-checked={a.on} scroll={false} title={a.name} className={`${s.dRow} ${a.on ? s.dRowOn : ""}`}>
            <span className={`${s.dRowVal} tabular`}>{a.value}</span>
            {a.off ? <span className={s.dRowOff}>−{a.off}%</span> : null}
            <Price usd={a.usd} className={s.dRowPrice} />
            <span className={s.dRowTick}><Icon name="check" /></span>
          </Link>
        ))}
      </div>
    </>
  );
}
