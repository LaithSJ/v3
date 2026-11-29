"use client";

import { useRef, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import s from "./DenominationRows.module.css";

/** A horizontally scrolling row (snap on touch/trackpad) with previous/next buttons for mouse users. */
export default function RowScroller({ children, prev, next }: { children: ReactNode; prev: string; next: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    // direction-aware: scrollBy follows the writing direction's sign in RTL, so use the visual sign
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: dir * (rtl ? -1 : 1) * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return (
    <div className={s.wrap}>
      <button type="button" className={`${s.nav} ${s.navPrev}`} onClick={() => go(-1)} aria-label={prev}><Icon name="chevron-right" className="i-sm flip" /></button>
      <div className={s.scroller} ref={ref}>{children}</div>
      <button type="button" className={`${s.nav} ${s.navNext}`} onClick={() => go(1)} aria-label={next}><Icon name="chevron-right" className="i-sm" /></button>
    </div>
  );
}
