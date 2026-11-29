"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import BrandMark from "@/components/ui/BrandMark";
import Icon from "@/components/ui/Icon";
import { fmtCount } from "@/i18n/fmt";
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
  const { cart, cartReady, replaceCart, setCartNotes, openDrawer, price, cartCount, cartTotal } = useSite();
  const [phase, setPhase] = useState<Phase>("checking");

  const here = routes.checkoutReview(locale);
  const signIn = useAuthLink("login", { next: here });
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  });
  const ran = useRef<number | null>(null);
  const asked = useRef(false);
  const leaving = useRef(false); // this page already decided where to go (checkout, or back to the cart): do not also redirect for an empty cart

  // A soft navigation that has not finished after 3 s is replaced by a normal page load, so this page can never be left stuck on "Checking".
  const go = useCallback(
    (path: string) => {
      leaving.current = true;
      router.replace(path);
      setTimeout(() => {
        if (window.location.pathname.endsWith("/checkout/review")) window.location.assign(path);
      }, 3000);
    },
    [router],
  );

  const goBackToCart = useCallback(() => {
    leaving.current = true;
    openDrawer("cart");
    if (window.history.length > 1) router.back();
    else router.replace(routes.home(locale));
  }, [openDrawer, router, locale]);

  const run = useCallback(async () => {
    setPhase("checking");
    // Never wait forever: the cart hand-over gets 15 s, the check 12 s; anything slower ends in the "try again / continue" screen.
    const settled = await Promise.race([sync.settle().catch(() => false), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 15_000))]);
    if (!settled) return setPhase("error");
    const lines = cartRef.current;
    if (lines.length === 0) return go(routes.home(locale)); // nothing to check

    const res = await checkoutCall<Revalidated>("POST", "/revalidate", locale, { items: lines.map((l) => ({ denominationId: l.id, price: l.price })) }, "/api/checkout", 12_000);
    if (res.status === 401) return void refresh(); // session ended: the sign-in prompt takes over
    if (res.status === 409) return go(routes.checkout(locale)); // nothing to check: checkout explains it
    if (!res.data) return setPhase("error");

    if (res.data.allOk) {
      setCartNotes([]);
      return go(routes.checkout(locale));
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
  }, [sync, locale, router, refresh, setCartNotes, replaceCart, goBackToCart, go]);

  // Next keeps a page you left alive (hidden) and shows the same instance again on the next visit. Without this, the second visit
  // still "remembered" that the check had run, so it never asked the API again and stayed on "Checking" with no request at all.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- every visit starts a fresh check
    setPhase("checking");
    return () => {
      ran.current = null;
      leaving.current = false;
      asked.current = false;
    };
  }, []);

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
    void run().catch(() => setPhase("error")); // an unexpected failure must not leave the page on "Checking" forever
  }, [user, cartReady, sync.ready, modal, here, run]);

  // The cart became empty while this page was open (items removed from the cart drawer in another tab, or after a refresh): nothing to check, go home.
  const empty = cartReady && sync.ready && user != null && cart.length === 0;
  useEffect(() => {
    if (!empty || leaving.current) return;
    go(routes.home(locale));
  }, [empty, go, locale]);

  const shown: Phase | "signin" = user === null ? "signin" : phase;
  return (
    <div className={s.page} data-clarity-mask="True">
      <div className={s.stepsBar}>
        <div className="container">
          <ol className={s.progress} aria-label={t.stepsLabel}>
            <li className={s.done}><span><Icon name="check" className="i-xs" /></span>{t.steps.cart}</li>
            <li className={s.cur} aria-current="step"><span>2</span>{t.steps.checkout}</li>
            <li><span>3</span>{t.steps.codes}</li>
          </ol>
        </div>
      </div>
      <div className={`container ${s.body}`}>
        <div className={s.card} role="status" aria-live="polite">
          {shown === "checking" ? (
            <>
              <div className={s.bar} aria-hidden="true"><i /></div>
              <div className={s.head}>
                <span className={s.shield}><Icon name="shield" className="i-lg" /></span>
                <div>
                  <h1>{t.title}</h1>
                  <p>{t.body}</p>
                </div>
              </div>
              {cart.length ? (
                <>
                  <ul className={s.lines}>
                    {cart.map((l) => (
                      <li key={l.id}>
                        <BrandMark slug={l.brand.slug} name={l.brand.name} image={l.image} box={44} />
                        <span className={s.name}><b>{l.name}</b><small className="tabular">{l.qty} × {price(l.price)}</small></span>
                        <span className={s.chip}><i aria-hidden="true" />{t.checking}</span>
                      </li>
                    ))}
                  </ul>
                  <div className={s.total}>
                    <span>{fmtCount(t.items, cartCount, locale)}</span>
                    <span>{t.total}</span>
                    <b className="tabular">{price(cartTotal)}</b>
                  </div>
                </>
              ) : null}
              <p className={s.note}><Icon name="lock" className="i-sm" />{t.noCharge}</p>
            </>
          ) : null}
          {shown === "signin" ? (
            <div className={s.solo}>
              <Icon name="lock" className="i-lg" />
              <h1>{t.signInTitle}</h1>
              <p>{t.signInBody}</p>
              <Link {...signIn} className="btn btn-dark btn-sm">{t.signIn}</Link>
            </div>
          ) : null}
          {shown === "error" ? (
            <div className={s.solo}>
              <Icon name="info" className="i-lg" />
              <h1>{t.errorTitle}</h1>
              <p>{t.errorBody}</p>
              <div className={s.actions}>
                <button type="button" className="btn btn-dark btn-sm" onClick={() => void run()}>{t.retry}</button>
                <Link href={routes.checkout(locale)} className="btn btn-ghost btn-sm">{t.continueAnyway}</Link>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
