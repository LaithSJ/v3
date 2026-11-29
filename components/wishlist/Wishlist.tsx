"use client";

import Link from "next/link";
import { useEffect } from "react";
import Icon from "@/components/ui/Icon";
import ProductCard, { type ProductLabels } from "@/components/ui/ProductCard";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWishlist } from "@/components/providers/WishlistProvider";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import home from "@/components/home/Home.module.css";
import s from "./Wishlist.module.css";

/**
 * /favorites. The signed-in customer's saved products, priced by the API (so a product that is no longer on sale,
 * or not allowed in the visitor's country, is simply not listed). Removing is the heart on each card.
 */
export default function Wishlist({ locale, t, homeLabel, labels }: { locale: Locale; t: Dictionary["wishlist"]; homeLabel: string; labels: ProductLabels }) {
  const { user } = useAuth();
  const { items, status, refresh } = useWishlist();
  const signIn = useAuthLink("login", { next: routes.favorites(locale) });
  const signedIn = Boolean(user);

  // always show the list as the server has it now (it may have changed on another device since the ids were read)
  useEffect(() => {
    if (signedIn) void refresh();
  }, [signedIn, refresh]);

  let body;
  if (user === undefined || (signedIn && status !== "ready" && status !== "error")) {
    body = <div className={s.skeleton} aria-hidden="true"><span /><span /><span /><span /></div>;
  } else if (!user) {
    body = (
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="heart" className="i-lg" /></span>
        <b>{t.signedOutTitle}</b>
        <p>{t.signedOutBody}</p>
        <Link {...signIn} className="btn btn-primary">{t.signIn}</Link>
      </div>
    );
  } else if (status === "error") {
    body = (
      <div className={s.empty} role="alert">
        <b>{t.loadError}</b>
        <p></p>
        <button type="button" className="btn btn-primary" onClick={() => void refresh()}>{t.retry}</button>
      </div>
    );
  } else if (!items.length) {
    body = (
      <div className={s.empty}>
        <span className={s.emptyIc}><Icon name="heart" className="i-lg" /></span>
        <b>{t.emptyTitle}</b>
        <p>{t.emptyBody}</p>
        <Link href={routes.shop(locale)} className="btn btn-primary">{t.browse}</Link>
      </div>
    );
  } else {
    body = (
      <div className={home.pGrid}>
        {items.map((p) => <ProductCard key={p.id} product={p} locale={locale} t={labels} />)}
      </div>
    );
  }

  return (
    <div className={`container ${s.page}`}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{homeLabel}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{t.title}</b>
      </nav>
      <div className={s.head}>
        <h1>{t.title}</h1>
        {signedIn && status === "ready" && items.length ? <span className={s.count}>{fmt(t.count, { n: items.length })}</span> : null}
      </div>
      {body}
    </div>
  );
}
