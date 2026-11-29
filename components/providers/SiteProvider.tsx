"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { USD, formatPrice, type DisplayCurrency } from "@/lib/format";

/** What the cart keeps per line: a snapshot for display. Checkout re-prices on the server. */
export type CartProduct = {
  id: number;
  slug: string;
  name: string;
  brand: { slug: string; name: string };
  category: { slug: string; name: string };
  faceValue: { amount: number; unit: string } | null;
  /** The denomination's own picture, when the cart line came from a source that has it (older saved carts do not). */
  image?: string | null;
  region: string | null;
  price: number;
  priceBeforeDiscount: number | null;
};
export type CartLine = CartProduct & { qty: number };

/** What the last check before checkout found on a cart line (shown in the cart drawer until dismissed). */
export type CartNote = { id: number; kind: "price" | "removed"; name: string; from?: number; to?: number };

export type Toast = { id: number; title: string; sub?: string; product?: CartProduct; action?: { label: string; run: () => void } };

type Ctx = {
  locale: Locale;
  currencies: DisplayCurrency[];
  currency: DisplayCurrency;
  setCurrency: (code: string) => void;
  price: (usd: number, whole?: boolean) => string;
  cart: CartLine[];
  cartCount: number;
  cartTotal: number;
  /** Adds `qty` (default 1) of a product, never more than `max` in total (default 99). */
  addToCart: (p: CartProduct, qty?: number, max?: number) => void;
  setQty: (id: number, qty: number) => void;
  removeFromCart: (id: number) => void;
  /** Replaces the whole cart (the server's answer after sign-in or checkout, or empty after paying). */
  replaceCart: (lines: CartLine[]) => void;
  /** False until the saved cart was read from this browser (the first render is always empty). */
  cartReady: boolean;
  /** Changes found by the check before checkout (price moved, product no longer sold). */
  cartNotes: CartNote[];
  setCartNotes: (notes: CartNote[]) => void;
  drawer: "menu" | "cart" | null;
  openDrawer: (d: "menu" | "cart") => void;
  closeDrawer: () => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
};

const SiteContext = createContext<Ctx | null>(null);

const CART_KEY = "egiftly_cart_v3";
const CURRENCY_KEY = "egiftly_currency";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked (private mode): the cart still works for this page view */
  }
}

export function SiteProvider({ locale, currencies, children }: { locale: Locale; currencies: DisplayCurrency[]; children: ReactNode }) {
  const list = currencies.length ? currencies : [USD];
  const [currency, setCurrencyState] = useState<DisplayCurrency>(list[0]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [drawer, setDrawer] = useState<Ctx["drawer"]>(null);
  const [cartNotes, setCartNotes] = useState<CartNote[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const loaded = useRef(false);
  const toastId = useRef(0);

  // Restore saved currency and cart after hydration (server HTML is always USD and empty cart).
  useEffect(() => {
    const code = read<string>(CURRENCY_KEY, "USD");
    const saved = list.find((c) => c.code === code);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from browser storage
    if (saved) setCurrencyState(saved);
    setCart(read<CartLine[]>(CART_KEY, []).filter((l) => l && typeof l.id === "number" && l.qty > 0));
    loaded.current = true;
    setCartReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded.current) write(CART_KEY, cart);
  }, [cart]);

  // Lock page scroll while a drawer is open; Escape closes it.
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(null);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const setCurrency = useCallback(
    (code: string) => {
      const next = list.find((c) => c.code === code);
      if (!next) return;
      setCurrencyState(next);
      write(CURRENCY_KEY, code);
    },
    [list],
  );

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = ++toastId.current;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      setTimeout(() => dismissToast(id), 3200);
    },
    [dismissToast],
  );

  const addToCart = useCallback((p: CartProduct, qty = 1, max = 99) => {
    setCart((lines) => {
      const found = lines.find((l) => l.id === p.id);
      return found
        ? lines.map((l) => (l.id === p.id ? { ...l, qty: Math.min(max, l.qty + qty) } : l))
        : [...lines, { ...p, qty: Math.min(max, qty) }];
    });
  }, []);
  const setQty = useCallback((id: number, qty: number) => {
    setCart((lines) => (qty < 1 ? lines.filter((l) => l.id !== id) : lines.map((l) => (l.id === id ? { ...l, qty: Math.min(99, qty) } : l))));
  }, []);
  const removeFromCart = useCallback((id: number) => setCart((lines) => lines.filter((l) => l.id !== id)), []);
  const replaceCart = useCallback((lines: CartLine[]) => setCart(lines), []);

  const value = useMemo<Ctx>(
    () => ({
      locale,
      currencies: list,
      currency,
      setCurrency,
      price: (usd: number, whole?: boolean) => formatPrice(usd, currency, locale, whole),
      cart,
      cartCount: cart.reduce((a, l) => a + l.qty, 0),
      cartTotal: Math.round(cart.reduce((a, l) => a + l.price * l.qty, 0) * 100) / 100,
      addToCart,
      setQty,
      removeFromCart,
      replaceCart,
      cartReady,
      cartNotes,
      setCartNotes,
      drawer,
      openDrawer: (d: "menu" | "cart") => {
        if (d === "cart") setToasts([]); // the cart drawer shows the same thing: a toast would sit on top of its total and checkout button
        setDrawer(d);
      },
      closeDrawer: () => {
        // the drawer turns inert when it closes: move focus out first, or the browser warns about a focused element inside a hidden one
        if (typeof document !== "undefined") (document.activeElement as HTMLElement | null)?.blur?.();
        setDrawer(null);
      },
      toasts,
      toast,
      dismissToast,
    }),
    [locale, list, currency, setCurrency, cart, addToCart, setQty, removeFromCart, replaceCart, cartReady, cartNotes, drawer, toasts, toast, dismissToast],
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite(): Ctx {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite must be used inside <SiteProvider>");
  return ctx;
}
