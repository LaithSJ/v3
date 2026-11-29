"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuthLink, useAuthModal } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCartSync } from "@/components/providers/CartSync";
import { useSite, type CartNote } from "@/components/providers/SiteProvider";
import { checkoutCall } from "@/lib/checkout/client";
import type { Revalidated, ServerCart } from "@/lib/checkout/schemas";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./CheckoutReview.module.css";

type Phase = "checking" | "error";

/**
 * The step between the cart and /checkout. It only asks the API for one cheap look at the customer's cart (is every line
 * still on sale, is the price still the one they saw), shows a quiet progress state for exactly as long as that takes, and then:
 *  - all fine: opens checkout;
 *  - something changed: updates the cart to the API's truth, leaves a note on the cart for each change and goes back to the cart.
 * Nothing is charged or reserved here, and the pay step re-checks everything again.
 */
export default function CheckoutReview({ locale, t }: { locale: Locale; t: Dictionary["checkoutReview"] }) {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const modal = useAuthModal();
  const sync = useCartSync();
  const { cart, cartReady, replaceCart, setCartNotes, openDrawer } = useSite();
  const [phase, setPhase] = useState<Phase>("checking");

  const here = routes.checkoutReview(locale);
  const signIn = useAuthLink("login", { next: here });
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  });
  const ran = useRef<number | null>(null);
  const asked = useRef(false);

  const goBackToCart = useCallback(() => {
    openDrawer("cart");
    if (window.history.length > 1) router.back();
    else router.replace(routes.home(locale));
  }, [openDrawer, router, locale]);

  const run = useCallback(async () => {
    setPhase("checking");
    if (!(await sync.settle())) return setPhase("error");
    const lines = cartRef.current;
    if (lines.length === 0) return router.replace(routes.checkout(locale)); // checkout shows the empty cart

    const res = await checkoutCall<Revalidated>("POST", "/revalidate", locale, { items: lines.map((l) => ({ denominationId: l.id, price: l.price })) });
    if (res.status === 401) return void refresh(); // session ended: the sign-in prompt takes over
    if (res.status === 409) return router.replace(routes.checkout(locale)); // nothing to check: checkout explains it
    if (!res.data) return setPhase("error");

    if (res.data.allOk) {
      setCartNotes([]);
      return router.replace(routes.checkout(locale));
    }

    const names = new Map(lines.map((l) => [l.id, l.name]));
    const notes: CartNote[] = [];
    const gone: number[] = [];
    for (const l of res.data.items) {
      if (l.status === "unavailable") {
        gone.push(l.denominationId);
        notes.push({ id: l.denominationId, kind: "removed", name: names.get(l.denominationId) ?? "" });
      } else if (l.status === "price_changed" && l.price !== null && l.previousPrice !== undefined) {
        notes.push({ id: l.denominationId, kind: "price", name: names.get(l.denominationId) ?? "", from: l.previousPrice, to: l.price });
      }
    }

    // Show the API's own cart: new prices in, and lines that can no longer be bought out (they would block checkout).
    let fresh = await checkoutCall<ServerCart>("GET", "/cart", locale);
    for (const id of gone) {
      const next = await checkoutCall<ServerCart>("DELETE", `/cart/items/${id}`, locale);
      if (next.data) fresh = next;
    }
    if (fresh.data) sync.adopt(fresh.data);
    else replaceCart(lines.filter((l) => !gone.includes(l.id)));
    setCartNotes(notes);
    goBackToCart();
  }, [sync, locale, router, refresh, setCartNotes, replaceCart, goBackToCart]);

  useEffect(() => {
    if (!cartReady || user === undefined) return;
    if (user === null) {
      if (!asked.current) {
        asked.current = true;
        modal.open("login", { next: here });
      }
      return;
    }
    asked.current = false;
    if (!sync.ready || ran.current === user.id) return;
    ran.current = user.id;
    void run();
  }, [user, cartReady, sync.ready, modal, here, run]);

  const shown: Phase | "signin" = user === null ? "signin" : phase;
  return (
    <div className={s.page}>
      <div className="container">
        <div className={s.card} role="status" aria-live="polite">
          {shown === "checking" ? (
            <>
              <div className={s.spin} aria-hidden="true" />
              <h1>{t.title}</h1>
              <p>{t.body}</p>
            </>
          ) : null}
          {shown === "signin" ? (
            <>
              <Icon name="lock" className="i-lg" />
              <h1>{t.signInTitle}</h1>
              <p>{t.signInBody}</p>
              <Link {...signIn} className="btn btn-dark btn-sm">{t.signIn}</Link>
            </>
          ) : null}
          {shown === "error" ? (
            <>
              <Icon name="info" className="i-lg" />
              <h1>{t.errorTitle}</h1>
              <p>{t.errorBody}</p>
              <div className={s.actions}>
                <button type="button" className="btn btn-dark btn-sm" onClick={() => void run()}>{t.retry}</button>
                <Link href={routes.checkout(locale)} className="btn btn-ghost btn-sm">{t.continueAnyway}</Link>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
