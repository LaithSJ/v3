"use client";

import { useSite } from "@/components/providers/SiteProvider";

/** A USD amount shown in the visitor's chosen display currency. */
export default function Price({ usd, as: Tag = "span", className }: { usd: number; as?: "span" | "b" | "s"; className?: string }) {
  const { price } = useSite();
  return <Tag className={`tabular ${className ?? ""}`}>{price(usd)}</Tag>;
}
