"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { checkoutCall } from "@/lib/checkout/client";
import { routes } from "@/lib/routes";
import type { CardArt, CodesInfo, OrderCode, OrderInfo, Revealed } from "@/lib/order/schemas";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Order.module.css";

type T = Dictionary["order"];
type StatusKey = "pending" | "processing" | "completed" | "failed" | "refunded";
type Load = { state: "boot" } | { state: "ok"; info: OrderInfo } | { state: "missing" } | { state: "error" };

const BASE = "/api/order";
const POLL_MS = 5000;
const CODES_POLL_MS = 3000;
const CODES_MAX_HITS = 100;
const SUPPORT = "info@e-giftly.com";

const statusOf = (o: OrderInfo["order"]): StatusKey =>
  o.orderCompleted ? "completed" : o.orderFailed ? "failed" : o.orderRefunded ? "refunded" : o.orderPrecessing ? "processing" : "pending";
const isActive = (k: StatusKey) => k === "pending" || k === "processing";

function Art({ art }: { art?: CardArt | null }) {
  if (!art) return <span className={s.noArt}><Icon name="gift" /></span>;
  return <GiftCard brandSlug={art.brandSlug} brandName={art.brandName} categorySlug={art.categorySlug} faceValue={art.faceValue} seed={art.seed} />;
}

/** A string the browser must show left-to-right even on an Arabic page (codes, ids). */
const ltr = { dir: "ltr" as const, translate: "no" as const };

/**
 * The order page: where checkout lands, and where a payment gateway sends the customer back. It names the order
 * either by `?id=` or by what the gateway returns (`transactionId` + `paymentMethodId` / `resourcePath`), then
 * keeps the status fresh until the order is finished. Codes are never part of the status: the page asks the
 * API how many are ready, and only shows their values when the customer chooses to (one-time token, signed in).
 */
export default function OrderPage({ locale, t, homeLabel }: { locale: Locale; t: T; homeLabel: string }) {
  const { user } = useAuth();
  const search = useSearchParams();
  const pathname = usePathname();
  const queryString = search.toString();
  const here = queryString ? `${pathname}?${queryString}` : pathname;
  const signIn = useAuthLink("login", { next: here });
  const register = useAuthLink("register", { next: here });

  const [load, setLoad] = useState<Load>({ state: "boot" });
  const [orderId, setOrderId] = useState<number | null>(null);

  // ----------------------------------------------------------------------------- status
  const fetchOrder = useCallback(async (): Promise<OrderInfo | null> => {
    const res = await checkoutCall<OrderInfo>("GET", `/info?${queryString}`, locale, undefined, BASE);
    if (res.ok && res.data) {
      setLoad({ state: "ok", info: res.data });
      setOrderId(res.data.order.orderId);
      return res.data;
    }
    // keep showing what we have when a refresh fails; only a first failure is an error
    setLoad((cur) => (cur.state === "ok" ? cur : res.status === 404 ? { state: "missing" } : { state: "error" }));
    return null;
  }, [locale, queryString]);

  useEffect(() => {
    if (!user) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const info = await fetchOrder();
      if (stop) return;
      if (info && !isActive(statusOf(info.order))) return;
      if (!info) return; // a failed first load waits for the customer's "try again"
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [user, fetchOrder]);

  // A gateway sends the customer back with its own parameters: once we know the order, keep only `?id=`.
  useEffect(() => {
    if (orderId && !search.get("id")) window.history.replaceState(null, "", `${pathname}?id=${orderId}`);
  }, [orderId, search, pathname]);

  useEffect(() => {
    if (load.state !== "ok") return;
    document.title = `${t.metaTitle} #${load.info.order.orderId} | eGiftly`;
  }, [load, t.metaTitle]);

  // ----------------------------------------------------------------------------- render
  if (user === undefined) return <Shell><div className={s.skel} aria-hidden="true" /></Shell>;
  if (user === null) {
    return (
      <Shell>
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="lock" className="i-lg" /></span>
          <b>{t.guest.title}</b>
          <p>{t.guest.body}</p>
          <div className={s.emptyAct}>
            <Link {...signIn} className="btn btn-dark btn-sm">{t.guest.signIn}</Link>
            <Link {...register} className="btn btn-ghost btn-sm">{t.guest.register}</Link>
          </div>
        </div>
      </Shell>
    );
  }
  if (load.state === "boot") return <Shell><div className={s.skel} aria-hidden="true" /></Shell>;
  if (load.state === "missing" || load.state === "error") {
    const missing = load.state === "missing";
    return (
      <Shell>
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
          <b>{missing ? t.error.missingTitle : t.error.title}</b>
          <p>{missing ? t.error.missingBody : t.error.body}</p>
          <div className={s.emptyAct}>
            {missing ? <Link href={routes.home(locale)} className="btn btn-dark btn-sm">{t.help.home}</Link> : <button type="button" className="btn btn-dark btn-sm" onClick={() => { setLoad({ state: "boot" }); void fetchOrder(); }}>{t.error.retry}</button>}
          </div>
        </div>
      </Shell>
    );
  }
  return <Order info={load.info} locale={locale} t={t} homeLabel={homeLabel} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className={`container ${s.page}`}>{children}</div>;
}

// ================================================================================================= the order
function Order({ info, locale, t, homeLabel }: { info: OrderInfo; locale: Locale; t: T; homeLabel: string }) {
  const status = statusOf(info.order);
  const active = isActive(status);
  const direct = info.type === "direct";
  const showCodes = status === "completed" && !direct;
  const date = useMemo(() => {
    const d = new Date(info.order.orderDate.replace(" ", "T"));
    return Number.isNaN(d.getTime()) ? info.order.orderDate : new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(d);
  }, [info.order.orderDate, locale]);
  const [copied, setCopied] = useState(false);
  const total = info.payment.totals.find((r) => r.isTotal);
  const itemCount = info.items.reduce((n, i) => n + i.quantity, 0);
  const state = t.states[status];
  const lead = "lead" in state ? state.lead : direct ? state.leadDirect : state.leadCodes;
  const step = status === "pending" ? 1 : status === "processing" ? 2 : 4;

  return (
    <div className={`container ${s.page}`}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{homeLabel}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{t.crumbOrder} #{info.order.orderId}</b>
      </nav>

      <section className={`${s.hero} ${s[`hero_${status}`]}`} aria-live="polite">
        <div className={s.heroMain}>
          <span className={s.mark} aria-hidden="true">
            {status === "completed" ? <svg viewBox="0 0 52 52"><circle className={s.ring} cx="26" cy="26" r="24" /><path className={s.tick} d="M15 27l7 7 15-16" /></svg>
              : <Icon name={status === "failed" ? "alert" : status === "refunded" ? "refresh" : "clock"} className="i-lg" />}
          </span>
          <div>
            <span className={s.kicker}>
              {active ? <i className={s.pulse} /> : null}{state.kicker}
            </span>
            <h1>{state.title}</h1>
            <p>{lead}</p>
          </div>
        </div>
        <dl className={s.meta}>
          <div>
            <dt>{t.meta.number}</dt>
            <dd>
              <span {...ltr}>#{info.order.orderId}</span>
              <button
                type="button"
                className={s.copyMini}
                aria-label={t.copyNumber}
                onClick={() => { void navigator.clipboard?.writeText(String(info.order.orderId)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}
              >
                <Icon name={copied ? "check" : "copy"} className="i-sm" />
              </button>
            </dd>
          </div>
          <div><dt>{t.meta.date}</dt><dd>{date}</dd></div>
          <div><dt>{t.meta.paidWith}</dt><dd>{info.payment.method}</dd></div>
          {total ? <div><dt>{total.label}</dt><dd className={s.tabular} {...ltr}>{total.value}</dd></div> : null}
        </dl>
      </section>

      {status === "pending" || status === "processing" || status === "completed" ? (
        <ol className={s.steps} aria-label={t.meta.status}>
          {[t.steps.placed, t.steps.payment, t.steps.codes, t.steps.ready].map((label, i) => {
            const cls = i < step ? s.stepDone : i === step ? s.stepCur : "";
            return (
              <li key={label} className={cls} aria-current={i === step ? "step" : undefined}>
                <span className={s.stIc}>{i < step ? <Icon name="check" className="i-sm" /> : i + 1}</span>
                <div><b>{label}</b>{i === 0 ? <small>{date}</small> : null}</div>
              </li>
            );
          })}
        </ol>
      ) : null}
      {active ? <p className={s.live}><i className={s.pulse} />{t.live}</p> : null}

      <div className={`${s.grid} ${showCodes || direct ? "" : s.solo}`}>
        <section className={s.main}>
          {showCodes ? <Codes info={info} locale={locale} t={t} /> : null}
          {direct ? <Delivery info={info} t={t} /> : null}
        </section>

        <aside className={s.aside}>
          <div className={s.card}>
            <h2>{t.summary.title}<small>{new Intl.NumberFormat(intlLocale(locale)).format(itemCount)}</small></h2>
            <div className={s.sumItems}>
              {info.items.map((i, idx) => (
                <div key={idx} className={s.sumItem}>
                  <div className={s.sumArt}><Art art={i.art} /></div>
                  <div>
                    <b>{i.name}</b>
                    <small>{fmt(t.summary.qty, { n: i.quantity })} · <span {...ltr}>{i.price}</span></small>
                  </div>
                  <span className={s.tabular} {...ltr}>{i.total}</span>
                </div>
              ))}
            </div>
            <div className={s.sumLines}>
              {info.payment.totals.map((r, i) => (
                <div key={i} className={r.isTotal ? s.tot : undefined}><span>{r.label}</span><span className={s.tabular} {...ltr}>{r.value}</span></div>
              ))}
            </div>
            <p className={s.payBy}><Icon name="lock" className="i-sm" />{info.payment.method}</p>
          </div>
          <div className={`${s.card} ${s.help}`}>
            <span className={s.helpIc}><Icon name="headset" /></span>
            <div>
              <b>{t.help.title}</b>
              <span>{t.help.body}</span>
              <div className={s.helpAct}>
                <a href={`mailto:${SUPPORT}?subject=${encodeURIComponent(`#${info.order.orderId}`)}`} className="btn btn-dark btn-sm">{t.help.contact}</a>
                <Link href={routes.shop(locale)} className={s.linkArrow}>{t.help.shop}<Icon name="arrow-right" className="i-sm flip" /></Link>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ================================================================================================= direct top-ups
function Delivery({ info, t }: { info: OrderInfo; t: T }) {
  return (
    <div className={s.block}>
      <div className={s.blockHead}><div><h2>{t.direct.title}</h2></div></div>
      <div className={s.rows}>
        {info.items.map((i, idx) => {
          const st = (i.status ?? "pending") as keyof T["direct"]["status"];
          return (
            <div key={idx} className={s.row}>
              <div>
                <b>{i.brandName ? `${i.brandName} · ` : ""}{i.name}</b>
                {i.playerId ? <small>{t.direct.player}: <span {...ltr}>{i.playerId}</span></small> : null}
              </div>
              <span className={`${s.pill} ${st === "success" ? s.pillOk : st === "failed" ? s.pillBad : ""}`}>{t.direct.status[st] ?? i.status}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ================================================================================================= codes
function Codes({ info, locale, t }: { info: OrderInfo; locale: Locale; t: T }) {
  const c = t.codes;
  const orderId = info.order.orderId;
  const total = info.requestedQuantity;
  const [codes, setCodes] = useState<OrderCode[]>([]);
  const [counts, setCounts] = useState<Pick<CodesInfo, "orderPurchasedCodesQuantity" | "orderPendingCodesQuantity" | "orderCancelledCodesQuantity" | "newCodesReadyCount"> & { fetching: boolean; loaded: boolean }>({ fetching: true, loaded: false });
  const [token, setToken] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [copiedAll, setCopiedAll] = useState(false);
  const shown = useRef(0);
  const known = useRef<Set<number>>(new Set());
  const hits = useRef(0);
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);

  const reveal = useCallback(async (tk: string, onlyAlreadySeen: boolean): Promise<boolean> => {
    const res = await checkoutCall<Revealed>("POST", "/codes/reveal", locale, { orderId, revealToken: tk, onlyAlreadySeen }, BASE);
    if (res.ok && res.data) {
      const list = res.data.orderCodes;
      if (!onlyAlreadySeen) {
        const added = list.filter((x) => !known.current.has(x.codeId)).map((x) => x.codeId);
        if (added.length) {
          setFresh(new Set(added));
          setTimeout(() => setFresh(new Set()), 4000);
        }
      }
      known.current = new Set(list.map((x) => x.codeId));
      shown.current = list.length;
      setCodes(list);
      setToken(res.data.revealToken);
      setCounts((p) => ({ ...p, newCodesReadyCount: res.data!.newCodesReadyCount ?? 0, orderPendingCodesQuantity: res.data!.orderPendingCodesQuantity, orderCancelledCodesQuantity: res.data!.orderCancelledCodesQuantity }));
      return true;
    }
    if (!onlyAlreadySeen) setError(res.status === 403 ? c.error : res.message || c.error);
    return false;
  }, [locale, orderId, c.error]);

  const refresh = useCallback(async () => {
    const res = await checkoutCall<CodesInfo>("GET", `/codes/info?id=${orderId}`, locale, undefined, BASE);
    if (!res.ok || !res.data) return null;
    const d = res.data;
    setCounts({ orderPurchasedCodesQuantity: d.orderPurchasedCodesQuantity, orderPendingCodesQuantity: d.orderPendingCodesQuantity, orderCancelledCodesQuantity: d.orderCancelledCodesQuantity, newCodesReadyCount: d.newCodesReadyCount, fetching: d.fetchOrderCodes, loaded: true });
    const seenBefore = (d.orderPurchasedCodesQuantity ?? 0) - (d.newCodesReadyCount ?? 0);
    // codes this account was already shown (an earlier visit) come back without a click; new ones wait for the button
    if (shown.current === 0 && seenBefore > 0) await reveal(d.revealToken, true);
    else setToken(d.revealToken);
    return d;
  }, [orderId, locale, reveal]);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      hits.current += 1;
      const d = await refresh();
      if (stop) return;
      if ((d && !d.fetchOrderCodes) || hits.current >= CODES_MAX_HITS) return;
      timer = setTimeout(tick, CODES_POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [refresh]);

  const show = async () => {
    if (!token || revealing) return;
    setRevealing(true);
    setError(null);
    const ok = await reveal(token, false);
    if (!ok) void refresh(); // the one-time token may have expired: fetch a fresh one for the next click
    setRevealing(false);
  };

  const ready = counts.orderPurchasedCodesQuantity ?? 0;
  const waiting = (counts.newCodesReadyCount ?? 0) > 0;
  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(codes.map((x) => x.codeCardNumber).join("\n"));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      /* clipboard blocked: the codes stay selectable on screen */
    }
  };

  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <div>
          <h2>{c.title}</h2>
          <p>
            {!counts.loaded ? c.preparing : counts.fetching ? fmt(c.progress, { ready: nf.format(ready), total: nf.format(total) }) : c.allReady}
          </p>
        </div>
        {codes.length > 1 ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyAll()}>
            <Icon name={copiedAll ? "check" : "copy"} className="i-sm" />{copiedAll ? c.copiedAll : c.copyAll}
          </button>
        ) : null}
      </div>
      <div className={s.safe}><Icon name="lock" /><span>{c.safe}</span></div>

      {!counts.loaded ? <div className={s.codeSkel} aria-hidden="true" /> : null}

      {codes.length ? (
        <div className={s.codes}>
          {codes.map((x, i) => <CodeCard key={x.codeId} code={x} n={i + 1} total={codes.length} fresh={fresh.has(x.codeId)} t={t} />)}
        </div>
      ) : null}

      {counts.loaded && (counts.orderCancelledCodesQuantity ?? 0) > 0 ? <p className={s.note}>{fmt(c.cancelled, { n: nf.format(counts.orderCancelledCodesQuantity ?? 0) })}</p> : null}
      {counts.loaded && (counts.orderPendingCodesQuantity ?? 0) > 0 ? <p className={s.note}>{fmt(c.pendingMore, { n: nf.format(counts.orderPendingCodesQuantity ?? 0) })}</p> : null}

      {waiting ? (
        <div className={`${s.reveal} ${codes.length ? s.revealMore : ""}`}>
          <p>{codes.length ? fmt(c.summary, { shown: nf.format(codes.length), n: nf.format(counts.newCodesReadyCount ?? 0) }) : c.hidden}</p>
          <small>{c.hiddenMore}</small>
          {error ? <p className={s.err} role="alert">{error}</p> : null}
          <button type="button" className="btn btn-dark" onClick={() => void show()} disabled={revealing || !token}>
            <Icon name="eye" className="i-sm" />
            {revealing ? c.showing : codes.length ? fmt(c.showNew, { n: nf.format(counts.newCodesReadyCount ?? 0) }) : c.show}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CodeCard({ code, n, total, fresh, t }: { code: OrderCode; n: number; total: number; fresh: boolean; t: T }) {
  const c = t.codes;
  const [copied, setCopied] = useState<"code" | "serial" | null>(null);
  const copy = async (what: "code" | "serial", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <article className={`${s.codeCard} ${fresh ? s.fresh : ""}`}>
      <div className={s.cardTop}>
        <div className={s.cardArt}><Art art={code.art} /></div>
        <div className={s.cardName}>
          <b>{code.codeDenominationName}</b>
          <span>{total > 1 ? <>{fmt(c.of, { n, total })} · </> : null}{c.digital}</span>
        </div>
        <span className={s.pillOk}>
          {fresh ? <em className={s.newBadge}>{c.new}</em> : <Icon name="check" className="i-xs" />}{fresh ? null : c.delivered}
        </span>
      </div>
      <div className={s.codeRow}>
        <div><small>{c.code}</small><span className={s.code} {...ltr}>{code.codeCardNumber}</span></div>
        <button type="button" className={`btn btn-dark btn-sm ${copied === "code" ? s.copied : ""}`} onClick={() => void copy("code", code.codeCardNumber)}>
          <Icon name={copied === "code" ? "check" : "copy"} className="i-sm" />{copied === "code" ? c.copied : c.copy}
        </button>
      </div>
      {code.codeSerialNumber ? (
        <div className={s.codeRow}>
          <div><small>{c.serial}</small><span className={s.code} {...ltr}>{code.codeSerialNumber}</span></div>
          <button type="button" className={`btn btn-ghost btn-sm ${copied === "serial" ? s.copied : ""}`} onClick={() => void copy("serial", code.codeSerialNumber)}>
            <Icon name={copied === "serial" ? "check" : "copy"} className="i-sm" />{copied === "serial" ? c.copied : c.copy}
          </button>
        </div>
      ) : null}
      {code.codeExpiryDate ? <p className={s.expiry}>{c.expires}: <span {...ltr}>{code.codeExpiryDate}</span></p> : null}
    </article>
  );
}
