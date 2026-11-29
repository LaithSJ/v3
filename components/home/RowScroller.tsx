"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import s from "./DenominationRows.module.css";

/**
 * A horizontally scrolling row (snap on touch/trackpad) with previous/next buttons for mouse users.
 * The previous button is hidden at the first position and the next one at the last (or both when everything fits).
 */
export default function RowScroller({ children, prev, next }: { children: ReactNode; prev: string; next: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // scrollLeft is 0 at the start in both directions and goes negative in RTL, so compare its absolute value
    const x = Math.abs(el.scrollLeft);
    const start = x <= 2;
    const end = x + el.clientWidth >= el.scrollWidth - 2;
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", measure); ro.disconnect(); };
  }, [measure]);
  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    // direction-aware: scrollBy follows the writing direction's sign in RTL, so use the visual sign
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: dir * (rtl ? -1 : 1) * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return (
    <div className={s.wrap}>
      <button type="button" className={`${s.nav} ${s.navPrev} ${edge.start ? s.navOff : ""}`} onClick={() => go(-1)} aria-label={prev} disabled={edge.start} tabIndex={edge.start ? -1 : 0}><Icon name="chevron-right" className="i-sm" /></button>
      <div className={s.scroller} ref={ref}>{children}</div>
      <button type="button" className={`${s.nav} ${s.navNext} ${edge.end ? s.navOff : ""}`} onClick={() => go(1)} aria-label={next} disabled={edge.end} tabIndex={edge.end ? -1 : 0}><Icon name="chevron-right" className="i-sm flip" /></button>
    </div>
  );
}
