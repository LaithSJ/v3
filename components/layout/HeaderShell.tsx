"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useSite } from "@/components/providers/SiteProvider";
import { useSignInPrompt } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWishlist } from "@/components/providers/WishlistProvider";
import { routes } from "@/lib/routes";
import { LOCALES } from "@/i18n/config";
import s from "./Header.module.css";

export type MegaKey = string; // "all" or a category slug

type Labels = {
  menu: string;
  allCategories: string;
  hello: string;
  account: string;
  wishlist: string;
  wishlistSignIn: string;
  cart: string;
  languageTitle: string;
  languages: Record<string, string>;
  currencyTitle: string;
  currencyNames: Record<string, string>;
  currencyNote: string;
  navLabel: string;
  navAside: string;
  bestSellers: string;
  topup: string;
  anyAmount: string;
  more: string;
};

/** Category links shown in the nav bar (every active category fits); only beyond this many do the rest sit behind "More". */
const NAV_MAX = 8;

type Props = {
  t: Labels;
  logo: ReactNode;
  search: ReactNode;
  /** The account entry (sign-in link or signed-in menu), built on the server with its labels. */
  accountSlot: ReactNode;
  categories: { slug: string; name: string }[];
  panels: Record<MegaKey, ReactNode>;
};

/** Dropdown with outside-click and Escape handling; closes whenever the search opens. */
function Dropdown({ label, children, ariaLabel }: { label: ReactNode; children: (close: () => void) => ReactNode; ariaLabel: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  // One header overlay at a time: search, the mega menu and the other dropdowns all close this one.
  useEffect(() => {
    const close = () => setOpen(false);
    const onOther = (e: Event) => (e as CustomEvent<string>).detail !== id && setOpen(false);
    window.addEventListener("egiftly:search-opened", close);
    window.addEventListener("egiftly:mega-opened", close);
    window.addEventListener("egiftly:dropdown-opened", onOther);
    return () => {
      window.removeEventListener("egiftly:search-opened", close);
      window.removeEventListener("egiftly:mega-opened", close);
      window.removeEventListener("egiftly:dropdown-opened", onOther);
    };
  }, [id]);
  useEffect(() => {
    if (open) window.dispatchEvent(new CustomEvent("egiftly:dropdown-opened", { detail: id }));
  }, [open, id]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className={s.dd} ref={ref}>
      <button type="button" className={s.pill} aria-expanded={open} aria-haspopup="true" aria-label={ariaLabel} onClick={() => setOpen((o) => !o)}>
        {label}
        <Icon name="chevron-down" className={s.chev} />
      </button>
      {open ? <div className={s.ddPanel}>{children(() => setOpen(false))}</div> : null}
    </div>
  );
}

export default function HeaderShell({ t, logo, search, accountSlot, categories, panels }: Props) {
  const { locale, currency, currencies, setCurrency, cartCount, cartTotal, price, openDrawer } = useSite();
  const signInPrompt = useSignInPrompt();
  const { user } = useAuth();
  const { count: wishCount } = useWishlist();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mega, setMega] = useState<MegaKey | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mega) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMega(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mega]);

  // Only one header overlay at a time: the mega menu closes when search opens, and opening
  // the mega menu tells search to close.
  useEffect(() => {
    const onOther = () => {
      clearTimeout(timer.current);
      setMega(null);
    };
    window.addEventListener("egiftly:search-opened", onOther);
    window.addEventListener("egiftly:dropdown-opened", onOther);
    return () => {
      window.removeEventListener("egiftly:search-opened", onOther);
      window.removeEventListener("egiftly:dropdown-opened", onOther);
    };
  }, []);
  useEffect(() => {
    if (mega) window.dispatchEvent(new Event("egiftly:mega-opened"));
  }, [mega]);

  // Close the menu after navigation.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset UI state on route change
  useEffect(() => setMega(null), [pathname]);

  const desktop = () => window.innerWidth >= 1100;
  const hoverOpen = (key: MegaKey) => {
    if (!desktop()) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMega(key), 90);
  };
  const hoverClose = () => {
    if (!desktop()) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMega(null), 160);
  };
  const toggle = (key: MegaKey) => setMega((m) => (m === key ? null : key));

  return (
    <>
      <header className={`${s.hdr} ${scrolled ? s.scrolled : ""}`} onMouseLeave={hoverClose}>
        <div
          className={`container ${s.main}`}
          // Hovering anything in this row except the menu trigger (logo, search, wallet, cart...) closes the mega menu.
          onMouseOver={(e) => { if (mega && !(e.target as Element).closest('[aria-controls="mega-menu"]')) hoverClose(); }}
        >
          <button type="button" className={`${s.iconBtn} ${s.menuBtn}`} aria-label={t.menu} onClick={() => openDrawer("menu")}>
            <Icon name="menu" />
          </button>
          {logo}
          <button
            type="button"
            className={s.catBtn}
            aria-expanded={mega === "all"}
            aria-controls="mega-menu"
            onMouseEnter={() => hoverOpen("all")}
            onClick={() => toggle("all")}
          >
            <Icon name="grid" className="i-sm" />
            <span>{t.allCategories}</span>
            <Icon name="chevron-down" className={s.chev} />
          </button>

          {search}

          <div className={s.actions}>
            <Dropdown ariaLabel={t.languageTitle} label={<><Icon name="globe" className="i-sm" /><span>{t.languages[locale]}</span></>}>
              {(close) => (
                <>
                  <div className={s.ddTitle}>{t.languageTitle}</div>
                  {LOCALES.map((l) => (
                    <a key={l} lang={l} hrefLang={l} href={routes.switchLocale(pathname, l)} onClick={close} className={`${s.opt} ${l === locale ? s.optSel : ""}`}>
                      <span className={s.optL}><span className={s.code}>{l.toUpperCase()}</span>{t.languages[l]}</span>
                      <Icon name="check" className={`i-sm ${s.tick}`} />
                    </a>
                  ))}
                </>
              )}
            </Dropdown>
            {currencies.length > 1 ? (
              <Dropdown ariaLabel={t.currencyTitle} label={<span>{currency.code}</span>}>
                {(close) => (
                  <>
                    <div className={s.ddTitle}>{t.currencyTitle}</div>
                    {currencies.map((c) => (
                      <button key={c.code} type="button" className={`${s.opt} ${c.code === currency.code ? s.optSel : ""}`} onClick={() => { setCurrency(c.code); close(); }}>
                        <span className={s.optL}><span className={s.code}>{c.code}</span>{t.currencyNames[c.code] ?? c.code}</span>
                        <Icon name="check" className={`i-sm ${s.tick}`} />
                      </button>
                    ))}
                    <p className={s.ddNote}>{t.currencyNote}</p>
                  </>
                )}
              </Dropdown>
            ) : null}
            <span className={s.vsep} />
            {accountSlot}
            {user ? (
              <Link href={routes.favorites(locale)} className={`${s.iconBtn} ${s.wishBtn}`} aria-label={wishCount ? `${t.wishlist} (${wishCount})` : t.wishlist} prefetch={false}>
                <Icon name="heart" className="i-lg" />
                <span className={`badge ${wishCount ? "show" : ""}`} aria-hidden="true">{wishCount}</span>
              </Link>
            ) : (
              <button type="button" className={`${s.iconBtn} ${s.wishBtn}`} aria-label={t.wishlist} onClick={() => signInPrompt(t.wishlistSignIn)}>
                <Icon name="heart" className="i-lg" />
              </button>
            )}
            <button type="button" className={s.cartBtn} aria-label={`${t.cart} (${cartCount})`} onClick={() => openDrawer("cart")}>
              <span className={s.iconWrap}>
                <Icon name="bag" className="i-lg" />
                <span className={`badge ${cartCount ? "show" : ""}`} aria-hidden="true">{cartCount}</span>
              </span>
              <span className={`${s.cartTotal} tabular`}>{price(cartTotal)}</span>
            </button>
          </div>
        </div>

        <nav className={`container ${s.nav}`} aria-label={t.navLabel}>
          <div className={s.links}>
            {categories.slice(0, NAV_MAX).map((c) => (
              <Link
                key={c.slug}
                href={routes.category(locale, c.slug)}
                className={`${s.link} ${mega === c.slug ? s.linkActive : ""}`}
                onMouseEnter={() => hoverOpen(c.slug)}
                aria-expanded={mega === c.slug}
                aria-controls="mega-menu"
              >
                <span>{c.name}</span>
                <Icon name="chevron-down" className={s.chev} />
              </Link>
            ))}
            {categories.length > NAV_MAX ? (
              <Link
                href={routes.shop(locale)}
                className={`${s.link} ${mega === "all" ? s.linkActive : ""}`}
                onMouseEnter={() => hoverOpen("all")}
                aria-expanded={mega === "all"}
                aria-controls="mega-menu"
              >
                <span>{t.more}</span>
                <Icon name="chevron-down" className={s.chev} />
              </Link>
            ) : null}
            <Link href={routes.direct(locale)} className={`${s.link} ${s.hot}`} onMouseEnter={hoverClose}>{t.topup}</Link>
            {/* wide screens only: the row has no room for it below that (the footer and the mobile menu always have it) */}
            <Link href={routes.range(locale)} className={`${s.link} ${s.wideOnly}`} onMouseEnter={hoverClose}>{t.anyAmount}</Link>
            <Link href={`${routes.home(locale)}#bestsellers`} className={s.link} onMouseEnter={hoverClose}>{t.bestSellers}</Link>
          </div>
          <div className={s.aside}><Icon name="shield" /><span>{t.navAside}</span></div>
        </nav>

        <div id="mega-menu" className={`${s.mega} ${mega ? s.megaOpen : ""}`} onMouseEnter={() => clearTimeout(timer.current)} aria-hidden={!mega}>
          {mega ? <div className={`container ${s.megaInner}`}>{panels[mega]}</div> : null}
        </div>
      </header>
      <div className={`${s.dim} ${mega ? s.dimShow : ""}`} onClick={() => setMega(null)} aria-hidden="true" />
    </>
  );
}
