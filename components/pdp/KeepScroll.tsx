"use client";

import Link from "next/link";
import { useLayoutEffect, type ComponentProps } from "react";

const KEY = "pdp-scroll";

/**
 * A link between two products of the same family (another amount or region). Choosing one shows the loading skeleton for a moment,
 * which is shorter than the page, so the browser lands lower down (on a phone: at the footer). This link remembers where the customer
 * was and <RestoreScroll /> puts them back once the new product is shown.
 */
export function KeepScrollLink(props: ComponentProps<typeof Link>) {
  const { onClick, ...rest } = props;
  return (
    <Link
      {...rest}
      scroll={false}
      onClick={(e) => {
        try {
          sessionStorage.setItem(KEY, String(Math.round(window.scrollY)));
        } catch {
          /* storage blocked: the page just keeps the browser's own position */
        }
        onClick?.(e);
      }}
    />
  );
}

/** Rendered inside the product, so it runs when the new product has replaced the skeleton. */
export function RestoreScroll() {
  useLayoutEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved === null) return;
      sessionStorage.removeItem(KEY);
      window.scrollTo({ top: Number(saved) || 0, behavior: "instant" });
    } catch {
      /* nothing saved */
    }
  }, []);
  return null;
}
