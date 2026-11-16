"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { regionLabel } from "@/components/ui/ProductCard";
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
type Extras = { redeemFallback: string[]; regions: Dictionary["regions"]; related: ReactNode };

const BASE = "/api/order";
const POLL_MS = 5000;
const CODES_POLL_MS = 3000;
const CODES_MAX_HITS = 100;
const SUPPORT = "info@e-giftly.com";

const statusOf = (o: OrderInfo["order"]): StatusKey =>
  o.orderCompleted ? "completed" : o.orderFailed ? "failed" : o.orderRefunded ? "refunded" : o.orderPrecessing ? "processing" : "pending";
const isActive = (k: StatusKey) => k === "pending" || k === "processing";

/** A string the browser must show left-to-right even on an Arabic page (codes, ids). */
const ltr = { dir: "ltr" as const, translate: "no" as const };
const MASK = (v: string) => v.replace(/[A-Za-z0-9]/g, "•");
const PLACEHOLDER = "•••• •••• ••••";

/** A time the API sent ('Y-m-d H:i:s', the server's clock) as hours:minutes(:seconds) in the visitor's language. */
function clock(value: string | null | undefined, locale: Locale, seconds = true): string | null {
  if (!value) return null;
  const d = new Date(value.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(intlLocale(locale), { hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}), hour12: false }).format(d);
}

function Art({ art }: { art?: CardArt | null }) {
  if (!art) return <span className={s.noArt}><Icon name="gift" /></span>;
  return <GiftCard brandSlug={art.brandSlug} brandName={art.brandName} categorySlug={art.categorySlug} faceValue={art.faceValue} seed={art.seed} />;
}

/**
 * The order page: where checkout lands, and where a payment gateway sends the customer back. It names the order
 * either by `?id=` or by what the gateway returns (`transactionId` + `paymentMethodId` / `resourcePath`), then
 * keeps the status fresh until the order is finished. Codes are never part of the status: the page asks the
 * API how many are ready, and only fetches their values when the customer chooses to (one-time token, signed in).
 */
export default function OrderPage({ locale, t, homeLabel, redeemFallback, regions, related }: { locale: Locale; t: T; homeLabel: string } & Extras) {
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
      if (!info || !isActive(statusOf(info.order))) return; // a failed first load waits for the customer's "try again"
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
  if (user === undefined || (user && load.state === "boot")) return <OrderSkeleton />;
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
  if (load.state !== "ok") return null;
  return <Order info={load.info} locale={locale} t={t} homeLabel={homeLabel} redeemFallback={redeemFallback} regions={regions} related={related} />;
}

/** The page while the order loads: the same blocks in the same places as the loaded page, so nothing jumps. */
function OrderSkeleton() {
  return (
    <div className={`container ${s.page}`} role="status" aria-busy="true" aria-label="Loading">
      <div className={`${s.sk} ${s.skCrumbs}`} aria-hidden="true" />
      <div className={`${s.sk} ${s.skHero}`} aria-hidden="true" />
      <div className={`${s.sk} ${s.skSteps}`} aria-hidden="true" />
      <div className={s.grid} aria-hidden="true">
        <section className={s.main}>
          <div className={`${s.sk} ${s.skTitle}`} />
          <div className={`${s.sk} ${s.skNote}`} />
          <div className={s.codes}>
            {[0, 1].map((i) => <div key={i} className={`${s.sk} ${s.skCard}`} />)}
          </div>
        </section>
        <aside className={s.aside}>
          <div className={`${s.sk} ${s.skSummary}`} />
          <div className={`${s.sk} ${s.skHelp}`} />
        </aside>
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className={`container ${s.page}`}>{children}</div>;
}

// ================================================================================================= the order
function Order({ info, locale, t, homeLabel, redeemFallback, regions, related }: { info: OrderInfo; locale: Locale; t: T; homeLabel: string } & Extras) {
  const status = statusOf(info.order);
  const active = isActive(status);
  const direct = info.type === "direct";
  const showCodes = status === "completed" && !direct;
  const date = useMemo(() => {
    const d = new Date(info.order.orderDate.replace(" ", "T"));
    return Number.isNaN(d.getTime()) ? info.order.orderDate : new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
  }, [info.order.orderDate, locale]);
  const [copied, setCopied] = useState(false);
  const total = info.payment.totals.find((r) => r.isTotal);
  const itemCount = info.items.reduce((n, i) => n + i.quantity, 0);
  const state = t.states[status];
  const lead = "lead" in state ? state.lead : direct ? state.leadDirect : state.leadCodes;
  const step = status === "pending" ? 1 : status === "processing" ? 2 : 4;
  const tl = info.timeline;
  const stepTimes = [clock(tl.placed, locale), clock(tl.paid, locale), clock(tl.codes, locale), clock(tl.ready, locale)];

  return (
    <div className={`container ${s.page}`}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href={routes.home(locale)}>{homeLabel}</Link>
        <Icon name="chevron-right" className="i-xs flip" />
        <span>{t.crumbCart}</span>
        <Icon name="chevron-right" className="i-xs flip" />
        <span>{t.crumbCheckout}</span>
        <Icon name="chevron-right" className="i-xs flip" />
        <b>{status === "completed" ? t.crumbDone : `${t.crumbOrder} #${info.order.orderId}`}</b>
      </nav>

      <section className={`${s.hero} ${s[`hero_${status}`]}`} aria-live="polite">
        <div className={s.heroMain}>
          <span className={s.mark} aria-hidden="true">
            {status === "completed" ? <svg viewBox="0 0 52 52"><circle className={s.ring} cx="26" cy="26" r="24" /><path className={s.tick} d="M15 27l7 7 15-16" /></svg>
              : <Icon name={status === "failed" ? "alert" : status === "refunded" ? "refresh" : "clock"} className="i-lg" />}
          </span>
          <div>
            <span className={s.kicker}>
              {active ? <i className={s.pulse} /> : <Icon name="shield" className="i-sm" />}{state.kicker}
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
          {([["check", t.steps.placed], ["lock", t.steps.payment], ["key", t.steps.codes], ["zap", t.steps.ready]] as const).map(([icon, label], i) => {
            const cls = i < step ? s.stepDone : i === step ? s.stepCur : "";
            return (
              <li key={label} className={`${cls} ${i === 3 && step === 4 ? s.stepLast : ""}`} aria-current={i === step ? "step" : undefined}>
                <span className={s.stIc}>{i < step ? <Icon name={icon} className="i-sm" /> : i + 1}</span>
                <div><b>{label}</b>{i < step && stepTimes[i] ? <small>{stepTimes[i]}</small> : null}</div>
              </li>
            );
          })}
        </ol>
      ) : null}
      {active ? <p className={s.live}><i className={s.pulse} />{t.live}</p> : null}

      <div className={`${s.grid} ${showCodes || direct || active ? "" : s.solo}`}>
        <section className={s.main}>
          {showCodes ? <Codes info={info} locale={locale} t={t} redeemFallback={redeemFallback} regions={regions} /> : null}
          {direct ? <Delivery info={info} t={t} /> : null}
          {active && !direct ? <Waiting info={info} t={t} status={status === "processing" ? "processing" : "pending"} /> : null}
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
                <div key={i} className={r.isTotal ? s.tot : undefined}>
                  <span>{r.label}</span><span className={s.tabular} {...ltr}>{r.value}</span>
                </div>
              ))}
              <div><span>{t.codes.delivery}</span><span>{t.codes.deliveryValue}</span></div>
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

      {related}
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

// ================================================================================================= waiting (pending / processing)
/** The codes area before the order is ready: the same cards as the finished page, greyed out, one per code ordered. */
function Waiting({ info, t, status }: { info: OrderInfo; t: T; status: "pending" | "processing" }) {
  const c = t.codes;
  const lines = info.items.flatMap((i) => Array.from({ length: Math.max(1, i.quantity) }, () => ({ art: i.art, name: i.name })));
  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <div>
          <h2>{c.title}</h2>
          <p>{t.waiting.sub}</p>
        </div>
      </div>
      <div className={s.safe}><Icon name="lock" /><span>{c.safe}</span></div>
      <div className={s.codes}>
        {lines.map((l, i) => (
          <article key={i} className={`${s.codeCard} ${s.waiting}`} style={{ animationDelay: `${i * 60}ms` }} aria-hidden="true">
            <div className={s.cardTop}>
              <div className={s.cardArt}><Art art={l.art} /></div>
              <div className={s.cardName}>
                <b>{l.name}</b>
                <span className={s.cardSub}>
                  {lines.length > 1 ? <span>{fmt(c.of, { n: i + 1, total: lines.length })}</span> : null}
                  <span>{c.digital}</span>
                </span>
              </div>
              <span className={`${s.pillOk} ${s.pillWait}`}><i className={s.pulse} />{t.waiting[status]}</span>
            </div>
            <div className={s.cardBody}>
              <div className={s.codeBox}>
                <span className={`${s.codeText} ${s.masked}`} dir="ltr">{PLACEHOLDER}</span>
                <span className="btn btn-ghost" aria-disabled="true"><Icon name="eye" className="i-sm" />{c.reveal}</span>
                <span className="btn btn-dark" aria-disabled="true"><Icon name="copy" className="i-sm" />{c.copy}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ================================================================================================= codes
/** One card on the page: a delivered code (`code` set once its value has been fetched) or its placeholder. */
type Slot = { key: string; code?: OrderCode; art?: CardArt | null; name: string };

function Codes({ info, locale, t, redeemFallback, regions }: { info: OrderInfo; locale: Locale; t: T; redeemFallback: string[]; regions: Dictionary["regions"] }) {
  const c = t.codes;
  const orderId = info.order.orderId;
  const total = info.requestedQuantity;
  const [codes, setCodes] = useState<OrderCode[]>([]);
  const [counts, setCounts] = useState<Pick<CodesInfo, "orderPurchasedCodesQuantity" | "orderPendingCodesQuantity" | "orderCancelledCodesQuantity" | "newCodesReadyCount"> & { fetching: boolean; loaded: boolean }>({ fetching: true, loaded: false });
  const [token, setToken] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set()); // positions whose value is unmasked
  const [open, setOpen] = useState<Set<number>>(new Set()); // positions with "how to redeem" open
  const [copied, setCopied] = useState<number | null>(null);
  const count = useRef(0);
  const hits = useRef(0);
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);

  const reveal = useCallback(async (tk: string, onlyAlreadySeen: boolean): Promise<OrderCode[] | null> => {
    const res = await checkoutCall<Revealed>("POST", "/codes/reveal", locale, { orderId, revealToken: tk, onlyAlreadySeen }, BASE);
    if (res.ok && res.data) {
      const list = res.data.orderCodes;
      count.current = list.length;
      setCodes(list);
      setToken(res.data.revealToken);
      setCounts((p) => ({ ...p, newCodesReadyCount: res.data!.newCodesReadyCount ?? 0, orderPendingCodesQuantity: res.data!.orderPendingCodesQuantity, orderCancelledCodesQuantity: res.data!.orderCancelledCodesQuantity }));
      return list;
    }
    if (!onlyAlreadySeen) setError(res.message || c.error);
    return null;
  }, [locale, orderId, c.error]);

  const refresh = useCallback(async () => {
    const res = await checkoutCall<CodesInfo>("GET", `/codes/info?id=${orderId}`, locale, undefined, BASE);
    if (!res.ok || !res.data) return null;
    const d = res.data;
    setCounts({ orderPurchasedCodesQuantity: d.orderPurchasedCodesQuantity, orderPendingCodesQuantity: d.orderPendingCodesQuantity, orderCancelledCodesQuantity: d.orderCancelledCodesQuantity, newCodesReadyCount: d.newCodesReadyCount, fetching: d.fetchOrderCodes, loaded: true });
    const seenBefore = (d.orderPurchasedCodesQuantity ?? 0) - (d.newCodesReadyCount ?? 0);
    // codes this account was already shown (an earlier visit) come back without a click, masked like the rest
    if (count.current === 0 && seenBefore > 0) await reveal(d.revealToken, true);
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

  const ready = counts.orderPurchasedCodesQuantity ?? 0;

  // the cards: every code that exists, with a placeholder for each one whose value has not been fetched yet
  const lines = useMemo(() => info.items.flatMap((i) => Array.from({ length: Math.max(1, i.quantity) }, () => ({ art: i.art, name: i.name }))), [info.items]);
  const slots: Slot[] = useMemo(() => {
    const out: Slot[] = codes.map((x) => ({ key: `c${x.codeId}`, code: x, art: x.art, name: x.codeDenominationName }));
    for (let i = codes.length; i < ready; i++) out.push({ key: `p${i}`, art: lines[i]?.art, name: lines[i]?.name ?? "" });
    return out;
  }, [codes, ready, lines]);

  /** Fetch the values of every code not fetched yet (what the one-time token allows); resolves with the full list. */
  const fetchAll = useCallback(async (): Promise<OrderCode[] | null> => {
    if (count.current >= ready && count.current > 0) return codes;
    if (!token || revealing) return null;
    setRevealing(true);
    setError(null);
    const list = await reveal(token, false);
    if (!list) void refresh(); // the one-time token may have expired: fetch a fresh one for the next click
    setRevealing(false);
    return list;
  }, [token, revealing, reveal, refresh, ready, codes]);

  const toggle = async (i: number) => {
    if (shown.has(i)) return setShown((p) => { const n = new Set(p); n.delete(i); return n; });
    const list = await fetchAll();
    if (list && list[i]) setShown((p) => new Set(p).add(i));
  };
  const allShown = slots.length > 0 && slots.every((_, i) => shown.has(i));
  const toggleAll = async () => {
    if (allShown) return setShown(new Set());
    const list = await fetchAll();
    if (list) setShown(new Set(list.map((_, i) => i)));
  };
  const copy = async (i: number, which: "code" | "serial") => {
    const list = await fetchAll();
    const x = list?.[i];
    if (!x) return;
    setShown((p) => new Set(p).add(i));
    try {
      await navigator.clipboard.writeText(which === "code" ? x.codeCardNumber : x.codeSerialNumber);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked: the value stays selectable on screen */
    }
  };
  const print = async () => {
    const list = await fetchAll();
    if (!list) return;
    setShown(new Set(list.map((_, i) => i)));
    setTimeout(() => window.print(), 80);
  };

  const delivered = clock(info.timeline.codes ?? info.timeline.ready, locale, false);

  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <div>
          <h2>{c.title}</h2>
          <p>
            {!counts.loaded ? c.preparing
              : counts.fetching ? fmt(c.progress, { ready: nf.format(ready), total: nf.format(total) })
              : delivered ? fmt(c.deliveredAt, { n: ready === 1 ? c.countOne : fmt(c.count, { n: nf.format(ready) }), time: delivered })
              : c.allReady}
          </p>
        </div>
        {slots.length ? (
          <div className={s.tools}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleAll()} disabled={revealing}>
              <Icon name={allShown ? "eye-off" : "eye"} className="i-sm" /><span>{revealing ? c.showing : allShown ? c.hideAll : c.revealAll}</span>
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void print()} disabled={revealing}>
              <Icon name="printer" className="i-sm" />{c.print}
            </button>
          </div>
        ) : null}
      </div>
      <div className={s.safe}><Icon name="lock" /><span>{c.safe}</span></div>
      {error ? <p className={s.err} role="alert">{error}</p> : null}

      {!counts.loaded ? <div className={s.codeSkel} aria-hidden="true" /> : null}

      {slots.length ? (
        <div className={s.codes}>
          {slots.map((slot, i) => {
            const x = slot.code;
            const visible = shown.has(i) && !!x;
            const art = slot.art;
            const region = regionLabel(art?.region ?? null, regions);
            const steps = open.has(i);
            return (
              <article key={slot.key} className={`${s.codeCard} ${steps ? s.stepsOpen : ""}`} style={{ animationDelay: `${i * 60}ms` }}>
                <div className={s.cardTop}>
                  <div className={s.cardArt}><Art art={art} /></div>
                  <div className={s.cardName}>
                    <b>{slot.name}</b>
                    <span className={s.cardSub}>
                      {region ? <span className={s.region}><Icon name="globe" className="i-xs" />{region}</span> : null}
                      {slots.length > 1 ? <span>{fmt(c.of, { n: i + 1, total: slots.length })}</span> : null}
                      <span>{c.digital}</span>
                    </span>
                  </div>
                  <span className={s.pillOk}><Icon name="check" className="i-xs" />{c.delivered}</span>
                </div>
                <div className={s.cardBody}>
                  <div className={s.codeBox}>
                    <span className={`${s.codeText} ${visible ? s.revealed : s.masked}`} {...ltr}>{visible ? x.codeCardNumber : x ? MASK(x.codeCardNumber) : PLACEHOLDER}</span>
                    <button type="button" className="btn btn-ghost" onClick={() => void toggle(i)} disabled={revealing} aria-pressed={visible}>
                      <Icon name={visible ? "eye-off" : "eye"} className="i-sm" />{visible ? c.hide : c.reveal}
                    </button>
                    <button type="button" className={`btn btn-dark ${copied === i ? s.copied : ""}`} onClick={() => void copy(i, "code")} disabled={revealing}>
                      <Icon name={copied === i ? "check" : "copy"} className="i-sm" />{copied === i ? c.copied : c.copy}
                    </button>
                  </div>
                  <div className={s.pin}>
                    {x?.codeSerialNumber ? <span>{c.serial} <b {...ltr}>{visible ? x.codeSerialNumber : MASK(x.codeSerialNumber)}</b></span> : null}
                    <span>{c.order} <b {...ltr}>#{orderId}</b></span>
                    {x?.codeExpiryDate ? <span>{c.expires} <b {...ltr}>{x.codeExpiryDate}</b></span> : null}
                  </div>
                </div>
                <div className={s.cardFoot}>
                  <button type="button" aria-expanded={steps} onClick={() => setOpen((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
                    <Icon name="info" className="i-sm" />{c.howTo}<Icon name="chevron-down" className={`i-sm ${s.chev}`} />
                  </button>
                </div>
                <div className={s.stepsWrap}>
                  <div>
                    {art?.redeem ? (
                      <div className={s.redeemText} dangerouslySetInnerHTML={{ __html: art.redeem }} />
                    ) : (
                      <ol className={s.redeemSteps}>{redeemFallback.map((step) => <li key={step}>{step}</li>)}</ol>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {counts.loaded && (counts.orderCancelledCodesQuantity ?? 0) > 0 ? <p className={s.note}>{fmt(c.cancelled, { n: nf.format(counts.orderCancelledCodesQuantity ?? 0) })}</p> : null}
      {counts.loaded && (counts.orderPendingCodesQuantity ?? 0) > 0 ? <p className={s.note}>{fmt(c.pendingMore, { n: nf.format(counts.orderPendingCodesQuantity ?? 0) })}</p> : null}
    </div>
  );
}
