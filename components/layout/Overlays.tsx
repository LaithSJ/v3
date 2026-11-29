"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import GiftCard from "@/components/ui/GiftCard";
import { useSite } from "@/components/providers/SiteProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWishlist } from "@/components/providers/WishlistProvider";
import { useAuthLink, useAuthModal, useSignInPrompt } from "@/components/auth/AuthModalProvider";
import { cardStyle } from "@/lib/card-art/style";
import { categoryIcon } from "@/lib/category-icon";
import { routes } from "@/lib/routes";
import { LOCALES } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { addToCart as trackAddToCart, itemOfProduct } from "@/lib/analytics/gtag";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Chrome.module.css";

export type OverlayLabels = {
  a11y: Dictionary["a11y"];
  drawer: Dictionary["drawer"];
  cart: Dictionary["cart"];
  tabbar: Dictionary["tabbar"];
  language: Dictionary["language"];
  account: Dictionary["auth"]["account"];
  header: Pick<Dictionary["header"], "topup" | "bestSellers"> & { anyAmount: string };
  regions: Dictionary["regions"];
};

type Category = { slug: string; name: string; brands: { slug: string; name: string }[] };

function MenuDrawer({ t, categories }: { t: OverlayLabels; categories: Category[] }) {
  const { locale, drawer, closeDrawer, currencies, currency, setCurrency, toast } = useSite();
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const signInLink = useAuthLink("login");
  const registerLink = useAuthLink("register");
  const [openCat, setOpenCat] = useState<string | null>(null);
  const open = drawer === "menu";
  return (
    <aside className={`${s.drawer} ${s.left} ${open ? s.drawerOpen : ""}`} aria-label={t.a11y.menu} aria-hidden={!open} inert={!open}>
      <div className={s.head}>
        <Link href={routes.home(locale)} onClick={closeDrawer} aria-label={t.a11y.home}>
          <Image src="/media/logo-tight.webp" alt="" width={535} height={178} sizes="80px" />
        </Link>
        <button type="button" className={s.iconBtn} aria-label={t.a11y.close} onClick={closeDrawer}><Icon name="x" /></button>
      </div>
      <div className={s.body}>
        <div className={s.user}>
          {user ? (
            <>
              <b>{fmt(t.account.hello, { name: user.name.split(/\s+/)[0] || user.email })}</b>
              <span dir="ltr">{user.email}</span>
              <div className={s.row}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    await logout();
                    closeDrawer();
                    toast({ title: t.account.signedOut });
                  }}
                >
                  {t.account.signOut}
                </button>
              </div>
            </>
          ) : (
            <>
              <b>{t.drawer.welcome}</b>
              <span>{t.drawer.prompt}</span>
              <div className={s.row}>
                <Link className="btn btn-dark btn-sm" {...signInLink} onClick={(e) => { signInLink.onClick(e); closeDrawer(); }}>{t.drawer.signIn}</Link>
                <Link className="btn btn-ghost btn-sm" {...registerLink} onClick={(e) => { registerLink.onClick(e); closeDrawer(); }}>{t.drawer.register}</Link>
              </div>
            </>
          )}
        </div>
        <div className={s.sec}>
          <div className={s.secT}>{t.drawer.shopByCategory}</div>
          {categories.map((c) => {
            const isOpen = openCat === c.slug;
            return (
              <div key={c.slug} className={`${s.acc} ${isOpen ? s.accOpen : ""}`}>
                <button type="button" className={s.accBtn} aria-expanded={isOpen} onClick={() => setOpenCat(isOpen ? null : c.slug)}>
                  <span className={s.accIc}><Icon name={categoryIcon(c.slug)} /></span>
                  {c.name}
                  <Icon name="chevron-down" className={s.accChev} />
                </button>
                <div className={s.accPanel}>
                  <div>
                    <ul>
                      {c.brands.map((b) => (
                        <li key={b.slug}>
                          <Link href={routes.brand(locale, c.slug, b.slug)} onClick={closeDrawer} tabIndex={isOpen ? 0 : -1}>
                            <span className={s.sw} style={{ background: cardStyle(b.slug, b.name, c.slug).background }} />
                            {b.name}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link href={routes.category(locale, c.slug)} onClick={closeDrawer} tabIndex={isOpen ? 0 : -1} style={{ fontWeight: 600, color: "var(--ink)" }}>
                          {fmt(t.drawer.viewAllIn, { name: c.name })}
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className={s.sec}>
          <Link href={routes.direct(locale)} className={`${s.mLink} ${s.mHot}`} onClick={closeDrawer}><Icon name="zap" />{t.header.topup}</Link>
          <Link href={routes.range(locale)} className={s.mLink} onClick={closeDrawer}><Icon name="card" />{t.header.anyAmount}</Link>
          <Link href={`${routes.home(locale)}#bestsellers`} className={s.mLink} onClick={closeDrawer}><Icon name="trending" />{t.header.bestSellers}</Link>
          <Link href={routes.site(locale, "faq")} className={s.mLink} onClick={closeDrawer}><Icon name="headset" />{t.drawer.help}</Link>
        </div>
        <div className={s.sec}>
          <div className={s.secT}>{t.drawer.language}</div>
          <div className={s.seg}>
            {LOCALES.map((l) => (
              <a key={l} lang={l} hrefLang={l} href={routes.switchLocale(pathname, l)} className={l === locale ? s.sel : ""} aria-current={l === locale ? "true" : undefined}>
                {t.language[l]}
              </a>
            ))}
          </div>
        </div>
        {currencies.length > 1 ? (
          <div className={s.sec} style={{ paddingBottom: 28 }}>
            <div className={s.secT}>{t.drawer.currency}</div>
            <div className={s.seg}>
              {currencies.map((c) => (
                <button key={c.code} type="button" className={c.code === currency.code ? s.sel : ""} aria-pressed={c.code === currency.code} onClick={() => setCurrency(c.code)}>
                  {c.code}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

/** A cart note with {name}/{from}/{to} placeholders; the amounts stay left-to-right inside Arabic text and use the shop's own digits. */
function noteText(template: string, values: Record<string, string>) {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    if (!key || !(key in values)) return part;
    return key === "name" ? values[key] : <bdi key={i} className="tabular">{values[key]}</bdi>;
  });
}

function CartDrawer({ t }: { t: OverlayLabels }) {
  const { locale, drawer, closeDrawer, cart, cartCount, cartTotal, setQty, removeFromCart, price, cartNotes, setCartNotes } = useSite();
  const open = drawer === "cart";
  const { user } = useAuth();
  const { open: openAuth, preload } = useAuthModal();
  const saved = cart.reduce((a, l) => a + (l.priceBeforeDiscount ? (l.priceBeforeDiscount - l.price) * l.qty : 0), 0);
  return (
    <aside className={`${s.drawer} ${s.right} ${open ? s.drawerOpen : ""}`} aria-label={t.cart.title} aria-hidden={!open} inert={!open}>
      <div className={s.head}>
        <h2>{t.cart.title} {cartCount ? <small>{cartCount === 1 ? t.cart.item : fmt(t.cart.items, { n: cartCount })}</small> : null}</h2>
        <button type="button" className={s.iconBtn} aria-label={t.a11y.close} onClick={closeDrawer}><Icon name="x" /></button>
      </div>
      <div className={s.body}>
        {cartNotes.length ? (
          <div className={s.cartNotes} role="alert">
            <div className={s.cnHead}>
              <b><Icon name="info" className="i-sm" />{t.cart.notesTitle}</b>
              <button type="button" className={s.iconBtn} aria-label={t.cart.dismiss} onClick={() => setCartNotes([])}><Icon name="x" className="i-xs" /></button>
            </div>
            <ul>
              {cartNotes.map((n) => (
                <li key={`${n.kind}-${n.id}`}>
                  {n.kind === "price"
                    ? noteText(t.cart.priceChanged, { name: n.name, from: price(n.from ?? 0), to: price(n.to ?? 0) })
                    : n.name ? noteText(t.cart.removed, { name: n.name }) : t.cart.removedUnnamed}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!cart.length ? (
          <div className={s.cartEmpty}>
            <div className={s.ceIc}><Icon name="bag" className="i-lg" /></div>
            <b>{t.cart.empty}</b>
            <p>{t.cart.emptyBody}</p>
            <Link href={`${routes.home(locale)}#bestsellers`} className="btn btn-dark btn-sm" onClick={closeDrawer}>{t.cart.browse}</Link>
          </div>
        ) : (
          <>
            <div className={s.shipBar}><Icon name="zap" />{t.cart.instantBar}</div>
            {cart.map((l) => {
              const note = cartNotes.find((n) => n.kind === "price" && n.id === l.id);
              const region = l.region ? ((t.regions as Record<string, string>)[l.region] ?? l.region) : null;
              return (
                <div key={l.id} className={s.ci}>
                  <div><GiftCard brandSlug={l.brand.slug} brandName={l.brand.name} categorySlug={l.category.slug} faceValue={l.faceValue} image={l.image} seed={l.slug} /></div>
                  <div>
                    <div className={s.ciName}>{l.name}</div>
                    <div className={s.ciMeta}>
                      {region ? <span className="region"><Icon name="globe" />{region}</span> : null}
                      <span>{t.cart.digital}</span>
                    </div>
                    {note ? <div className={s.ciChanged}>{fmt(t.cart.wasPrice, { from: price(note.from ?? 0) })}</div> : null}
                    <div className={s.ciRow}>
                      <div className={s.qty}>
                        <button type="button" aria-label={t.a11y.decrease} onClick={() => setQty(l.id, l.qty - 1)}><Icon name="minus" /></button>
                        <span aria-live="polite">{l.qty}</span>
                        <button type="button" aria-label={t.a11y.increase} onClick={() => { setQty(l.id, l.qty + 1); trackAddToCart(itemOfProduct(l, 1)); }}><Icon name="plus" /></button>
                      </div>
                      <span className={`${s.ciPrice} tabular`}>{price(l.price * l.qty)}</span>
                    </div>
                    <button type="button" className={s.ciRm} onClick={() => removeFromCart(l.id)}>{t.cart.remove}</button>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
      {cart.length ? (
        <div className={s.foot}>
          <div className={s.line}><span>{t.cart.subtotal}</span><span className="tabular">{price(cartTotal)}</span></div>
          {saved > 0 ? <div className={`${s.line} ${s.save}`}><span>{t.cart.youSave}</span><span className="tabular">−{price(saved)}</span></div> : null}
          <div className={s.line}><span>{t.cart.delivery}</span><span>{t.cart.deliveryValue}</span></div>
          <div className={`${s.line} ${s.total}`}><span>{t.cart.total}</span><span className="tabular">{price(cartTotal)}</span></div>
          <Link
            href={routes.checkoutReview(locale)}
            className="btn btn-primary"
            onMouseEnter={user === null ? preload : undefined}
            onFocus={user === null ? preload : undefined}
            onClick={(e) => {
              closeDrawer();
              // signed out: ask for the account here and carry on to checkout afterwards, instead of bouncing through a login page
              if (user !== null || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              openAuth("login", { next: routes.checkoutReview(locale) });
            }}
          ><Icon name="lock" className="i-sm" />{t.cart.checkout}
          </Link>
          <div className={s.note}><Icon name="shield" />{t.cart.note}</div>
        </div>
      ) : null}
    </aside>
  );
}

function Toasts({ t }: { t: OverlayLabels }) {
  const { toasts, dismissToast } = useSite();
  return (
    <div className={s.toasts} role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className={s.toast}>
          {x.product ? (
            <div className={s.tArt}><GiftCard brandSlug={x.product.brand.slug} brandName={x.product.brand.name} categorySlug={x.product.category.slug} faceValue={x.product.faceValue} image={x.product.image} seed={x.product.slug} /></div>
          ) : (
            <span className={s.tIc}><Icon name="info" /></span>
          )}
          <div className={s.tTxt}><b>{x.title}</b>{x.sub ? <span>{x.sub}</span> : null}</div>
          {x.action ? (
            <button type="button" className={s.tAct} onClick={() => { x.action!.run(); dismissToast(x.id); }}>{x.action.label}</button>
          ) : (
            <button type="button" className={s.tAct} aria-label={t.a11y.close} onClick={() => dismissToast(x.id)}><Icon name="x" className="i-xs" /></button>
          )}
        </div>
      ))}
    </div>
  );
}

function TabBar({ t }: { t: OverlayLabels }) {
  const { locale, openDrawer, cartCount } = useSite();
  const signInPrompt = useSignInPrompt();
  const { user } = useAuth();
  const { count: wishCount } = useWishlist();
  const pathname = usePathname();
  const wishHref = routes.favorites(locale);
  return (
    <nav className={s.tabbar} aria-label={t.a11y.quickNav}>
      <Link href={routes.home(locale)} className={pathname === routes.home(locale) ? s.tabSel : ""} aria-current={pathname === routes.home(locale) ? "page" : undefined}>
        <Icon name="home" />{t.tabbar.home}
      </Link>
      <button type="button" onClick={() => openDrawer("menu")}><Icon name="grid" />{t.tabbar.categories}</button>
      <button type="button" onClick={() => window.dispatchEvent(new Event("egiftly:search"))}><Icon name="search" />{t.tabbar.search}</button>
      {user ? (
        <Link href={wishHref} prefetch={false} className={pathname === wishHref ? s.tabSel : ""} aria-current={pathname === wishHref ? "page" : undefined}>
          <Icon name="heart" />{t.tabbar.wishlist}
          <span className={`badge ${wishCount ? "show" : ""}`} aria-hidden="true">{wishCount}</span>
        </Link>
      ) : (
        <button type="button" onClick={() => signInPrompt(t.cart.wishlistSignIn)}><Icon name="heart" />{t.tabbar.wishlist}</button>
      )}
      <button type="button" onClick={() => openDrawer("cart")}>
        <Icon name="bag" />{t.tabbar.cart}
        <span className={`badge ${cartCount ? "show" : ""}`} aria-hidden="true">{cartCount}</span>
      </button>
    </nav>
  );
}

export default function Overlays({ t, categories }: { t: OverlayLabels; categories: Category[] }) {
  const { drawer, closeDrawer } = useSite();
  return (
    <>
      <div className={`${s.scrim} ${drawer ? s.scrimShow : ""}`} onClick={closeDrawer} aria-hidden="true" />
      <MenuDrawer t={t} categories={categories} />
      <CartDrawer t={t} />
      <Toasts t={t} />
      <TabBar t={t} />
    </>
  );
}
