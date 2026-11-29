"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import s from "./Pdp.module.css";

export type StockState = "checking" | "in" | "out" | "unknown";

const Ctx = createContext<{ stock: StockState; setStock: (s: StockState) => void }>({ stock: "checking", setStock: () => {} });

/** Shares the live stock answer between the buy box (which asks) and the product title (which shows a badge). */
export function StockScope({ children }: { children: ReactNode }) {
  const [stock, setStock] = useState<StockState>("checking");
  const value = useMemo(() => ({ stock, setStock }), [stock]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStockScope = () => useContext(Ctx);

/** A small "Out of stock" badge beside the product name; nothing is shown while checking, when in stock, or when the check failed. */
export function StockBadge({ label }: { label: string }) {
  const { stock } = useStockScope();
  if (stock !== "out") return null;
  return (
    <span className={s.titleOut} role="status">
      <Icon name="alert" className="i-sm" />
      {label}
    </span>
  );
}
