"use client";

import Link from "next/link";
import { useState } from "react";
import s from "./Shop.module.css";

type Item = { slug: string; name: string; meta: string; href: string };

/**
 * The next catalogue level as chips in one wrapping row. The first `shown` are visible; the rest
 * are in the HTML (hidden) so their links stay crawlable, and "+N more" reveals them in place.
 */
export default function ChildChips({ items, shown, moreLabel, lessLabel }: { items: Item[]; shown: number; moreLabel: string; lessLabel: string }) {
  const [open, setOpen] = useState(false);
  const extra = items.length - shown;
  return (
    <div className={s.childList}>
      {items.map((c, i) => (
        <Link key={c.slug} href={c.href} className={s.child} hidden={!open && i >= shown}>
          <b>{c.name}</b>
          <small>{c.meta}</small>
        </Link>
      ))}
      {extra > 0 ? (
        <button type="button" className={s.moreChild} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? lessLabel : moreLabel}
        </button>
      ) : null}
    </div>
  );
}
