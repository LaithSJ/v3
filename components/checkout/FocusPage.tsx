"use client";

import { useEffect, useRef } from "react";

/**
 * Marks the page as "focused": a CSS rule in globals.css hides the store header, footer and drawers while this
 * marker exists. The server renders the marker (no flash on a direct visit), and this effect takes it away
 * whenever the page stops being shown. That matters because Next keeps the previous page's DOM around
 * (hidden) after a client-side navigation; without removing the marker, the store header would stay hidden
 * on the next page (e.g. the order page after paying) until a full reload.
 */
export default function FocusPage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.setAttribute("data-focus-page", "");
    return () => el?.removeAttribute("data-focus-page");
  }, []);
  return <div ref={ref} data-focus-page hidden />;
}
