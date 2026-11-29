"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SignInCard from "@/components/direct/SignInCard";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { checkoutCall } from "@/lib/checkout/client";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { ORDER_KEY, ordersQueryString, parseOrdersQuery, type AccountOrder, type AccountOrdersPage, type DisplayStatus, type OrdersQuery } from "@/lib/account/orders";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import OrderDetail, { detailLine } from "./OrderDetail";
import s from "./Orders.module.css";

type T = Dictionary["account"]["orders"];
const API = "/api/account/orders";
/** Below this width the list and the order are two screens (the account menu already takes a side column). */
const WIDE = "(min-width: 1021px)";
const CHIPS = ["all", "ready", "processing", "failed", "refunded"] as const;

/** The key of an order in `?order=`: the id the order page shows for a gift card or open amount, the number for a top-up. */
export const keyOf = (o: AccountOrder) => (o.type === "topup" ? o.number : String(o.orderId ?? o.id));

type Loaded = { qs: string; page: AccountOrdersPage };

/**
 * "My orders", split view: the list on the left and the selected order on the right, with no page loads. The state is the
 * address (`?status=&type=&q=&page=&order=`), so links and the back button work; the first page arrives from the server and
 * later pages and filters come from our own /api/account/orders. On a phone the order opens as its own screen.
 */
export default function OrdersSplit({ locale, t, initial, initialQs }: { locale: Locale; t: T; initial: AccountOrdersPage; initialQs: string }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const query = useMemo(() => parseOrdersQuery(sp), [sp]);
  const qs = ordersQueryString(query);
  const rawOrder = sp.get("order");
  const orderKey = rawOrder && ORDER_KEY.test(rawOrder) ? rawOrder : null;

  const [data, setData] = useState<Loaded>({ qs: initialQs, page: initial });
  const [failedQs, setFailedQs] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [extra, setExtra] = useState<{ key: string; item: AccountOrder | null } | null>(null);
  const [announce, setAnnounce] = useState("");
  const pushed = useRef(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);

  const loading = data.qs !== qs && failedQs !== qs;
  const items = data.page.items;

  // ---------------------------------------------------------------------------------------------- the address
  const go = useCallback((next: OrdersQuery, order: string | null, mode: "push" | "replace") => {
    const p = new URLSearchParams(ordersQueryString(next));
    if (order) p.set("order", order);
    const url = `${pathname}${p.size ? `?${p}` : ""}`;
    if (mode === "push") {
      pushed.current = true;
      window.history.pushState(null, "", url);
    } else window.history.replaceState(null, "", url);
  }, [pathname]);

  // ---------------------------------------------------------------------------------------------- the list
  useEffect(() => {
    if (data.qs === qs) return;
    let stop = false;
    void (async () => {
      const res = await checkoutCall<AccountOrdersPage>("GET", qs ? `?${qs}` : "", locale, undefined, API);
      if (stop) return;
      if (res.ok && res.data) {
        setFailedQs(null);
        setData({ qs, page: res.data });
      } else if (res.status === 401) setSignedOut(true);
      else setFailedQs(qs);
    })();
    return () => {
      stop = true;
    };
  }, [qs, data.qs, locale, attempt]);

  /** Re-read the current list without a loading state (counts and statuses after an order changed). */
  const refreshQuietly = useCallback(async () => {
    const res = await checkoutCall<AccountOrdersPage>("GET", qs ? `?${qs}` : "", locale, undefined, API);
    if (res.ok && res.data) setData({ qs, page: res.data });
  }, [qs, locale]);

  // ---------------------------------------------------------------------------------------------- the selection
  const found = orderKey ? items.find((o) => keyOf(o) === orderKey) ?? (extra?.key === orderKey ? extra.item : null) : null;
  const loadedHere = data.qs === qs;

  // An order named in the address but not on this page (a shared link, a refreshed page 3): look it up by its number.
  useEffect(() => {
    if (!orderKey || found || !loadedHere || extra?.key === orderKey) return;
    let stop = false;
    void (async () => {
      const res = await checkoutCall<AccountOrdersPage>("GET", `?q=${encodeURIComponent(orderKey)}`, locale, undefined, API);
      if (stop) return;
      setExtra({ key: orderKey, item: res.ok && res.data ? res.data.items.find((o) => keyOf(o) === orderKey) ?? null : null });
    })();
    return () => {
      stop = true;
    };
  }, [orderKey, found, loadedHere, extra, locale]);

  // On a wide screen an order is always open: the first one when none is named.
  useEffect(() => {
    if (orderKey || !loadedHere || !items.length || !window.matchMedia(WIDE).matches) return;
    if (new URLSearchParams(window.location.search).get("order")) return; // the address already names one: never overwrite it
    go(query, keyOf(items[0]), "replace");
  }, [orderKey, loadedHere, items, query, go]);

  // keep the selected row visible inside the list (a shared link or a refreshed page can select one below the fold)
  useEffect(() => {
    const box = listRef.current;
    const el = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !el) return;
    if (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, el.offsetTop - 8);
  }, [orderKey, items]);

  const select = useCallback((o: AccountOrder) => {
    const wide = window.matchMedia(WIDE).matches;
    go(query, keyOf(o), wide ? "replace" : "push");
    if (!wide) window.scrollTo({ top: 0 });
  }, [go, query]);

  const back = useCallback(() => {
    if (pushed.current) window.history.back();
    else go(query, null, "replace");
  }, [go, query]);

  const onStatus = useCallback((o: AccountOrder, status: DisplayStatus) => {
    setData((d) => ({ ...d, page: { ...d.page, items: d.page.items.map((x) => (x.number === o.number && x.type === o.type ? { ...x, status } : x)) } }));
    setAnnounce(fmt(t.statusChanged, { title: o.title, status: t.status[status] }));
    void refreshQuietly();
  }, [t, refreshQuietly]);

  // ---------------------------------------------------------------------------------------------- the search box
  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(typing.current), []);
  useEffect(() => {
    const sync = () => {
      if (searchBox.current && document.activeElement !== searchBox.current) searchBox.current.value = parseOrdersQuery(new URLSearchParams(window.location.search)).q;
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const filter = (status: OrdersQuery["status"]) => go({ ...query, status, page: 1 }, null, "push");
  const page = (n: number) => go({ ...query, page: n }, null, "push");
  const clearAll = () => {
    if (searchBox.current) searchBox.current.value = "";
    go({ status: null, type: null, q: "", page: 1 }, null, "push");
  };

  // ---------------------------------------------------------------------------------------------- keyboard (listbox)
  const onKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key) || !items.length) return;
    e.preventDefault();
    const cur = items.findIndex((o) => `opt-${keyOf(o)}` === (document.activeElement as HTMLElement | null)?.id);
    const at = cur < 0 ? Math.max(0, items.findIndex((o) => keyOf(o) === orderKey)) : cur;
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : Math.min(items.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
    const target = items[next];
    document.getElementById(`opt-${keyOf(target)}`)?.focus();
    if (window.matchMedia(WIDE).matches) select(target); // selection follows focus where the panel is beside the list
  };

  // ---------------------------------------------------------------------------------------------- render
  if (signedOut) return <SignInCard title={t.signedOut.title} body={t.signedOut.body} label={t.signedOut.signIn} />;

  const counts = data.page.counts;
  const active = query.status ?? "all";
  const noFilters = !query.status && !query.type && !query.q;
  const showEmpty = loadedHere && !items.length && noFilters;
  const showNone = loadedHere && !items.length && !noFilters;
  const failed = failedQs === qs;
  const detailView = Boolean(orderKey);

  return (
    <div>
      <p className="sr-only" aria-live="polite">{announce}</p>
      {showEmpty ? (
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="bag" className="i-lg" /></span>
          <b>{t.empty.title}</b>
          <p>{t.empty.body}</p>
          <div className={s.emptyAct}>
            <Link href={routes.shop(locale)} className="btn btn-primary btn-sm">{t.empty.shop}</Link>
            <Link href={routes.direct(locale)} className="btn btn-ghost btn-sm">{t.empty.direct}</Link>
          </div>
        </div>
      ) : (
        <>
          <div className={s.tools}>
            <div className={s.chips} role="group" aria-label={t.filters.label}>
              {CHIPS.map((c) => (
                <button key={c} type="button" className={s.fchip} aria-pressed={active === c} onClick={() => filter(c === "all" ? null : c)}>
                  {t.filters[c]}<small>{nf.format(counts[c])}</small>
                </button>
              ))}
            </div>
            <label className={s.search}>
              <Icon name="search" className="i-sm" />
              <span className="sr-only">{t.search.label}</span>
              <input
                ref={searchBox}
                type="search"
                defaultValue={query.q}
                placeholder={t.search.placeholder}
                maxLength={60}
                autoComplete="off"
                onChange={(e) => {
                  const v = e.target.value;
                  clearTimeout(typing.current);
                  typing.current = setTimeout(() => go({ ...parseOrdersQuery(new URLSearchParams(window.location.search)), q: v, page: 1 }, null, "replace"), 350);
                }}
              />
            </label>
          </div>

          <div className={s.split} data-view={detailView ? "detail" : "list"}>
            <div className={s.listCol}>
              {failed ? (
                <div className={s.listMsg} role="alert">
                  <Icon name="alert" className="i-lg" />
                  <b>{t.error.title}</b>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFailedQs(null); setAttempt((a) => a + 1); }}>{t.error.retry}</button>
                </div>
              ) : showNone ? (
                <div className={s.listMsg}>
                  <Icon name="search" className="i-lg" />
                  <b>{t.noResults.title}</b>
                  <span>{t.noResults.body}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearAll}>{t.noResults.clear}</button>
                </div>
              ) : (
                <div
                  ref={listRef}
                  className={`${s.list} ${loading ? s.busy : ""}`}
                  role="listbox"
                  aria-label={t.list.label}
                  aria-busy={loading}
                  onKeyDown={onKeys}
                >
                  {items.map((o, i) => {
                    const key = keyOf(o);
                    const selected = key === orderKey;
                    return (
                      <div
                        key={`${o.type}-${o.id}`}
                        id={`opt-${key}`}
                        role="option"
                        aria-selected={selected}
                        tabIndex={selected || (!found && i === 0) ? 0 : -1}
                        className={s.opt}
                        onClick={() => select(o)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            select(o);
                          }
                        }}
                      >
                        <span className={s.art}><span>{o.brand ? <GiftCard brandSlug={o.brand.slug} brandName={o.brand.name} image={o.brand.image} seed={o.number} sizes="48px" /> : null}</span></span>
                        <span className={s.optMain}>
                          <b>{o.title}</b>
                          <small>{detailLine(o, t)}</small>
                          <span className={`${s.chip} ${s[o.status]}`}>{t.status[o.status]}</span>
                        </span>
                        <span className={s.optEnd}>
                          <b className="tabular" dir="ltr">{formatPrice(o.total, USD, locale)}</b>
                          <small>{o.createdAt ? new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short" }).format(new Date(o.createdAt)) : ""}</small>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              {data.page.pages > 1 && !failed ? (
                <nav className={s.pager} aria-label={t.list.label}>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={query.page <= 1 || loading} onClick={() => page(query.page - 1)}>{t.list.prev}</button>
                  <span aria-live="polite">{fmt(t.list.page, { n: nf.format(data.page.page), total: nf.format(data.page.pages) })}</span>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={query.page >= data.page.pages || loading} onClick={() => page(query.page + 1)}>{t.list.next}</button>
                </nav>
              ) : null}
            </div>

            <div className={s.detailCol}>
              {found ? (
                <OrderDetail key={keyOf(found)} item={found} locale={locale} t={t} onStatus={onStatus} onBack={back} />
              ) : orderKey && loadedHere && extra?.key === orderKey ? (
                <div className={s.listMsg}>
                  <Icon name="alert" className="i-lg" />
                  <b>{t.detail.error}</b>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={back}>{t.detail.back}</button>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
