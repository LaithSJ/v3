"use client";

import { useSite } from "@/components/providers/SiteProvider";

/** A USD amount shown in the visitor's chosen display currency. `whole` drops decimals (band labels). */
export default function Price({ usd, as: Tag = "span", className, whole }: { usd: number; as?: "span" | "b" | "s"; className?: string; whole?: boolean }) {
  const { price } = useSite();
  return <Tag className={`tabular ${className ?? ""}`}>{price(usd, whole)}</Tag>;
}
