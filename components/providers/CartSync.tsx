"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cartPayload, cartSignature, checkoutCall, toCartLines } from "@/lib/checkout/client";
import type { ServerCart } from "@/lib/checkout/schemas";
import type { Locale } from "@/i18n/config";
import { useAuth } from "./AuthProvider";
import { useSite } from "./SiteProvider";

type Ctx = {
  /** True once the browser cart has been handed to the account's cart after sign-in. */
  ready: boolean;
  /** Resolves when the first merge is done and any pending cart change has reached the server. False if it could not. */
  settle: () => Promise<boolean>;
  /** The server cart is now the truth: show it in the browser cart too (without sending it back). */
  adopt: (cart: ServerCart) => void;
  /** The order was placed: the browser cart is empty and that is already how the server sees it (no push). */
  clear: () => void;
};

const CartSyncContext = createContext<Ctx | null>(null);

const PUSH_DELAY = 600;

/**
 * Keeps the browser cart and the signed-in customer's server cart together.
 *  - On sign-in (and on page load while signed in) the browser's guest cart is MERGED into the account's cart,
 *    then the browser cart shows the result (re-priced by the API).
 *  - While signed in, every change to the browser cart (add, quantity, remove) is sent to the server a moment
 *    later, replacing the server cart, so a removed item stays removed.
 * Signed out, nothing is sent: the cart lives in this browser only.
 * The server never trusts what is sent here beyond "which products, how many": it prices everything itself.
 */
export function CartSyncProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { user } = useAuth();
  const { cart, cartReady, replaceCart } = useSite();
  const [ready, setReady] = useState(false);

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart; // declared first: later effects and timers read the latest cart from here
  });
  const synced = useRef<string | null>(null); // signature the server is known to hold
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const merged = useRef<number | null>(null); // user id whose cart was merged
  const failed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const next = chain.current.then(task, task);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  const adopt = useCallback(
    (server: ServerCart) => {
      const lines = toCartLines(server);
      synced.current = cartSignature(lines);
      replaceCart(lines);
    },
    [replaceCart],
  );

  const clear = useCallback(() => {
    synced.current = cartSignature([]);
    replaceCart([]);
  }, [replaceCart]);

  const push = useCallback(
    () =>
      enqueue(async () => {
        const lines = cartRef.current;
        const sig = cartSignature(lines);
        if (sig === synced.current) return true;
        const res = await checkoutCall<ServerCart>("POST", "/cart", locale, { replace: true, items: cartPayload(lines) });
        if (res.ok) synced.current = sig;
        return res.ok;
      }),
    [enqueue, locale],
  );

  // Sign-in (or reload while signed in): merge the browser cart into the account's cart.
  useEffect(() => {
    if (!cartReady) return;
    if (!user) {
      merged.current = null;
      synced.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reflects the sign-out
      setReady(false);
      return;
    }
    if (merged.current === user.id) return;
    merged.current = user.id;
    void enqueue(async () => {
      const res = await checkoutCall<ServerCart>("POST", "/cart", locale, { items: cartPayload(cartRef.current) });
      failed.current = !res.ok;
      if (res.data) adopt(res.data);
      setReady(true);
    });
  }, [user, cartReady, locale, enqueue, adopt]);

  // Later changes while signed in: send them shortly after the customer stops clicking.
  const signature = cartSignature(cart);
  useEffect(() => {
    if (!ready || !user || signature === synced.current) return;
    timer.current = setTimeout(() => void push(), PUSH_DELAY);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [signature, ready, user, push]);

  const settle = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    await chain.current; // the first merge, if it is still running
    if (failed.current) return false;
    return push();
  }, [push]);

  const value = useMemo(() => ({ ready, settle, adopt, clear }), [ready, settle, adopt, clear]);
  return <CartSyncContext.Provider value={value}>{children}</CartSyncContext.Provider>;
}

export function useCartSync(): Ctx {
  const ctx = useContext(CartSyncContext);
  if (!ctx) throw new Error("useCartSync must be used inside <CartSyncProvider>");
  return ctx;
}
