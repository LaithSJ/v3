"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useSite } from "@/components/providers/SiteProvider";
import { useWish } from "@/components/ui/useWish";
import { toCartProduct } from "@/components/ui/ProductCard";
import { fmt } from "@/i18n/fmt";
import { addToCart as trackAddToCart, itemOfProduct, viewItem } from "@/lib/analytics/gtag";
import type { Product, Stock } from "@/lib/api/schemas";
import type { Dictionary } from "@/i18n/dictionaries";
import { useStockScope, type StockState } from "./StockScope";
import s from "./Pdp.module.css";

type T = Dictionary["pdp"];
const STOCK_DELAY_MS = 350;

/**
 * Price, live stock, quantity and the buy buttons. Stock is asked live (suppliers) after the
 * page loads; until it answers, or if the check fails, buying stays possible and checkout
 * confirms availability, as on the current site.
 */
export default function BuyBox({ product, qtyLimit, t, labels }: { product: Product; qtyLimit: number; t: T; labels: { addedTitle: string; viewCart: string; off: string } }) {
  const { price, addToCart, setQty: setCartQty, cart, cartReady, toast, openDrawer, locale } = useSite();
  const inCart = cart.find((l) => l.id === product.id)?.qty ?? 0;
  const [qty, setQty] = useState(1);
  // Start from what is already in the cart (it is read from this browser after the first render, and changes when another amount is opened).
  useEffect(() => {
    if (cartReady) setQty(Math.min(qtyLimit, Math.max(1, inCart)));
  }, [cartReady, inCart, product.id, qtyLimit]);
  const { stock, setStock } = useStockScope();
  const [livePrice, setLivePrice] = useState(product.price);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- another amount: forget the old answer until the new check returns
    setStock("checking");
    const ctrl = new AbortController();
    // Wait a moment before asking the supplier: someone clicking through amounts costs one check, for the amount they stop on.
    const timer = setTimeout(() => {
      fetch(`/api/stock/${encodeURIComponent(product.slug)}?locale=${locale}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<Stock>) : Promise.reject(new Error(String(r.status)))))
        .then((d) => {
          setStock(d.inStock ? "in" : "out");
          if (d.priceChanged && d.newPrice > 0) setLivePrice(d.newPrice);
        })
        .catch((e: Error) => e.name !== "AbortError" && setStock("unknown"));
    }, STOCK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [product.slug, locale, setStock]);

  // analytics: one view_item per product page view (the ref also absorbs React's double effect run in development)
  const viewed = useRef<number | null>(null);
  useEffect(() => {
    if (viewed.current === product.id) return;
    viewed.current = product.id;
    viewItem(itemOfProduct(product));
  }, [product]);

  const item = { ...toCartProduct(product), price: livePrice };
  const out = stock === "out";
  const same = inCart > 0 && qty === inCart;
  const add = (andCheckout = false) => {
    // The selector is the quantity wanted in total: set the line to it, never add it on top of what is already there.
    if (inCart) setCartQty(item.id, qty);
    else addToCart(item, qty, qtyLimit);
    const delta = inCart ? qty - inCart : qty; // only what this click added
    if (delta > 0) trackAddToCart(itemOfProduct(item, delta));
    if (andCheckout) {
      openDrawer("cart");
      return;
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
    toast({ title: labels.addedTitle, sub: `${qty} × ${product.name}`, product: item, action: { label: labels.viewCart, run: () => openDrawer("cart") } });
  };

  return (
    <>
      <div className={s.priceBox}>
        <div>
          <div className={s.pbMain}>
            <b className="tabular">{price(livePrice * qty)}</b>
            {product.priceBeforeDiscount ? <s className="tabular">{price(product.priceBeforeDiscount * qty)}</s> : null}
            {product.discountPercent ? <span className={s.save}>{fmt(labels.off, { n: product.discountPercent })}</span> : null}
          </div>
          {livePrice !== product.price ? <p className={s.pbNote}>{t.priceUpdated}</p> : null}
        </div>
        <div className={s.pbMeta}>
          <span className={`${s.stock} ${s[`stock_${stock}`] ?? ""}`} role="status">
            {stock === "checking" ? t.checking : stock === "in" ? t.inStock : stock === "out" ? t.outOfStock : t.stockUnknown}
          </span>
          <span>{t.delivery}</span>
        </div>
      </div>

      {out ? <p className={s.outNote}><Icon name="alert" className="i-sm" />{t.outNote}</p> : null}

      <div className={s.actions}>
        <div className={s.qty} role="group" aria-label={fmt(t.qtyMax, { n: qtyLimit })}>
          <button type="button" aria-label="−" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}><Icon name="minus" /></button>
          <span className="tabular" aria-live="polite">{qty}</span>
          <button type="button" aria-label="+" onClick={() => setQty((q) => Math.min(qtyLimit, q + 1))} disabled={qty >= qtyLimit}><Icon name="plus" /></button>
        </div>
        <button type="button" className={`btn btn-primary ${s.add} ${added ? s.added : ""}`} onClick={() => (same ? openDrawer("cart") : add())} disabled={out}>
          <Icon name={added || same ? "check" : "bag"} />{added ? t.added : same ? t.inCart : inCart ? t.updateCart : t.add}
        </button>
      </div>
      <button type="button" className={`btn btn-dark ${s.buyNow}`} onClick={() => add(true)} disabled={out}>
        <Icon name="zap" />{t.buyNow}
      </button>
      <p className={s.qtyNote}>{fmt(t.qtyMax, { n: qtyLimit })}</p>
    </>
  );
}

/** Share (native sheet, else copy the link) and wishlist (needs an account, like elsewhere). */
export function Tools({ t, signIn, name, productId }: { t: T; signIn: string; name: string; productId: number }) {
  const { toast } = useSite();
  const wish = useWish(productId, name, signIn);
  const share = async () => {
    const url = window.location.href.split("?")[0];
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast({ title: t.linkCopied });
      }
    } catch {
      /* dismissed */
    }
  };
  return (
    <div className={s.tools}>
      <button type="button" className={s.tool} aria-label={t.share} onClick={share}><Icon name="share" /></button>
      <button type="button" className={`${s.tool}${wish.on ? ` ${s.toolOn}` : ""}`} aria-label={t.wishlist} aria-pressed={wish.on} onClick={wish.toggle}><Icon name="heart" /></button>
    </div>
  );
}
