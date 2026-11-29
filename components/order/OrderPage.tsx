"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSite } from "@/components/providers/SiteProvider";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { regionLabel } from "@/components/ui/ProductCard";
import { checkoutCall } from "@/lib/checkout/client";
import { gaItem, once, purchase } from "@/lib/analytics/gtag";
import { routes } from "@/lib/routes";
import type { CardArt, OrderCode, OrderInfo } from "@/lib/order/schemas";
import ProgressSteps from "@/components/order/ProgressSteps";
import { useCodeReveal } from "@/lib/order/useCodeReveal";
import StepUpPrompt from "./StepUpPrompt";
import { fmt, fmtCount } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Order.module.css";

type T = Dictionary["order"];
type StatusKey = "pending" | "processing" | "completed" | "failed" | "refunded";
type Load = { state: "boot" } | { state: "ok"; info: OrderInfo } | { state: "missing" } | { state: "error" };
type Extras = { redeemFallback: string[]; regions: Dictionary["regions"]; related: ReactNode };

const BASE = "/api/order";
const POLL_MS = 5000;
const SUPPORT = "info@e-giftly.com";

/** An order the API still calls "pending" but whose payment has succeeded (wallet orders wait for the supplier job) is already being prepared. */
const statusOf = (i: OrderInfo): StatusKey => {
  const o = i.order;
  return o.orderCompleted ? "completed" : o.orderFailed ? "failed" : o.orderRefunded ? "refunded" : o.orderPrecessing || (o.orderPending && i.payment.status === "success") ? "processing" : "pending";
};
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
  return <GiftCard brandSlug={art.brandSlug} brandName={art.brandName} categorySlug={art.categorySlug} faceValue={art.faceValue} image={art.image} seed={art.seed} />;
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
      if (!info || !isActive(statusOf(info))) return; // a failed first load waits for the customer's "try again"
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
  return <div className={`container ${s.page}`} data-clarity-mask="True">{children}</div>;
}

// ================================================================================================= the order
function Order({ info, locale, t, homeLabel, redeemFallback, regions, related }: { info: OrderInfo; locale: Locale; t: T; homeLabel: string } & Extras) {
  const status = statusOf(info);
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
  // analytics: one `purchase` per order, only once it is completed and only for a fresh order (an old one opened from the order list on
  // another browser must not be counted again). The numbers come from the API's own rows in USD; the guard is kept per browser.
  const analytics = info.analytics;
  useEffect(() => {
    if (status !== "completed" || !analytics || analytics.kind === "direct" || !analytics.items.length) return;
    const placed = new Date(info.order.orderDate.replace(" ", "T")).getTime();
    if (Number.isFinite(placed) && Math.abs(Date.now() - placed) > 48 * 3600 * 1000) return;
    const id = info.order.orderId;
    once(`ga_purchase_${id}`, () => purchase(String(id), analytics.value, analytics.items.map((i) => gaItem({ id: i.id, name: i.name, brandName: i.brand, categoryName: i.category, price: i.price, quantity: i.quantity }))), "local");
  }, [status, analytics, info.order.orderId, info.order.orderDate]);
  const stepTimes = [clock(tl.placed, locale), clock(tl.paid, locale), clock(tl.codes, locale), clock(tl.ready, locale)];

  return (
    <div className={`container ${s.page}`} data-clarity-mask="True">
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
        <ProgressSteps
          label={t.meta.status}
          step={step}
          steps={[{ icon: "check", label: t.steps.placed, time: stepTimes[0] }, { icon: "lock", label: t.steps.payment, time: stepTimes[1] }, { icon: "key", label: t.steps.codes, time: stepTimes[2] }, { icon: "zap", label: t.steps.ready, time: stepTimes[3] }]}
        />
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
  const [open, setOpen] = useState<Set<number>>(new Set()); // positions with "how to redeem" open
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);

  const { codes, counts, ready, revealing, error, shown, copied, toggle, toggleAll: toggleAllCodes, copy, print, proof } = useCodeReveal({ orderId, locale, errorText: c.error });

  // the cards: every code that exists, with a placeholder for each one whose value has not been fetched yet
  const lines = useMemo(() => info.items.flatMap((i) => Array.from({ length: Math.max(1, i.quantity) }, () => ({ art: i.art, name: i.name }))), [info.items]);
  const slots: Slot[] = useMemo(() => {
    const out: Slot[] = codes.map((x) => ({ key: `c${x.codeId}`, code: x, art: x.art, name: x.codeDenominationName }));
    for (let i = codes.length; i < ready; i++) out.push({ key: `p${i}`, art: lines[i]?.art, name: lines[i]?.name ?? "" });
    return out;
  }, [codes, ready, lines]);

  const allShown = slots.length > 0 && slots.every((_, i) => shown.has(i));
  const toggleAll = () => toggleAllCodes(slots.length);

  // New codes arriving while the page is open: tell the customer (toast with a View button that scrolls to them) and mark them "New" for a few seconds.
  const { toast } = useSite();
  const codesTop = useRef<HTMLDivElement>(null);
  const seenReady = useRef<number | null>(null);
  const [fresh, setFresh] = useState<[number, number] | null>(null); // positions [from, to) that just arrived
  useEffect(() => {
    if (!counts.loaded) return;
    const before = seenReady.current;
    seenReady.current = ready;
    if (before === null || ready <= before) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to the polled count growing
    setFresh([before, ready]);
    toast({ title: fmtCount(c.newToast, ready - before, locale, nf.format(ready - before)), action: { label: c.view, run: () => codesTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }) } });
    const timer = setTimeout(() => setFresh(null), 6000);
    return () => clearTimeout(timer);
  }, [ready, counts.loaded, toast, c.newToast, c.view, locale, nf]);

  // Codes that could not be delivered: the wallet already got that money back (the pending row ends as a cancellation after the refund).
  const cancelled = counts.cancelledCodes ?? [];
  const usd = useMemo(() => new Intl.NumberFormat(intlLocale(locale), { style: "currency", currency: "USD" }), [locale]);
  const refundTotal = cancelled.reduce((sum, x) => sum + x.amount, 0);

  const [copiedAll, setCopiedAll] = useState(false);
  const copyAll = async () => {
    if (!allShown || codes.length === 0) return; // only values that are already shown on screen
    try {
      await navigator.clipboard.writeText(codes.map((x) => x.codeCardNumber).join("\n"));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      /* clipboard blocked: the values stay selectable on screen */
    }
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
              : cancelled.length > 0 ? fmt(c.deliveredCount, { ready: nf.format(ready), n: nf.format(cancelled.length) })
              : delivered ? fmt(c.deliveredAt, { n: ready === 1 ? c.countOne : fmt(c.count, { n: nf.format(ready) }), time: delivered })
              : c.allReady}
          </p>
        </div>
        {slots.length ? (
          <div className={s.tools}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleAll()} disabled={revealing}>
              <Icon name={allShown ? "eye-off" : "eye"} className="i-sm" /><span>{revealing ? c.showing : allShown ? c.hideAll : c.revealAll}</span>
            </button>
            {allShown && slots.length > 1 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyAll()}>
                <Icon name={copiedAll ? "check" : "copy"} className="i-sm" /><span>{copiedAll ? fmt(c.copiedAllN, { n: nf.format(codes.length) }) : c.copyAll}</span>
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void print()} disabled={revealing}>
              <Icon name="printer" className="i-sm" />{c.print}
            </button>
          </div>
        ) : null}
      </div>
      <div ref={codesTop} />
      <div className={s.safe}><Icon name="lock" /><span>{c.safe}</span></div>
      {counts.loaded && counts.fetching ? <p className={s.live}><Icon name="refresh" className="i-sm" />{c.liveNote}</p> : null}
      {error ? <p className={s.err} role="alert">{error}</p> : null}
      <StepUpPrompt proof={proof} t={c.stepUp} />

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
                  {fresh && i >= fresh[0] && i < fresh[1] ? <span className={s.newBadge}>{c.new}</span> : null}
                  <span className={s.pillOk}><Icon name="check" className="i-xs" />{c.delivered}</span>
                </div>
                <div className={s.cardBody}>
                  <div className={s.codeBox}>
                    <span className={`${s.codeText} ${visible ? s.revealed : s.masked}`} {...ltr}>{visible ? x.codeCardNumber : x ? MASK(x.codeCardNumber) : PLACEHOLDER}</span>
                    <button type="button" className="btn btn-ghost" onClick={() => void toggle(i)} disabled={revealing} aria-pressed={visible}>
                      <Icon name={visible ? "eye-off" : "eye"} className="i-sm" />{visible ? c.hide : c.reveal}
                    </button>
                    <button type="button" className={`btn btn-dark ${copied === i ? s.copied : ""}`} onClick={() => void copy(i, "code")} disabled={revealing || !visible}>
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

      {counts.loaded && cancelled.length > 0 ? (
        <>
          <div className={s.codes}>
            {cancelled.map((x, i) => (
              <article key={`x${i}`} className={`${s.codeCard} ${s.refundCard}`}>
                <div className={s.cardTop}>
                  <div className={s.cardArt}><Art art={x.art} /></div>
                  <div className={s.cardName}>
                    <b>{x.name || x.art?.brandName}</b>
                    <span className={s.cardSub}>
                      <span>{x.refunded ? fmt(c.refundedLine, { amount: usd.format(x.amount) }) : c.refundingLine}</span>
                    </span>
                  </div>
                  <span className={s.pillRefund}><Icon name="refresh" className="i-xs" />{c.refundedPill}</span>
                </div>
              </article>
            ))}
          </div>
          <p className={s.note}>{fmt(fmtCount(c.cancelled, cancelled.length, locale, nf.format(cancelled.length)), { amount: usd.format(refundTotal) })}</p>
        </>
      ) : null}
      {counts.loaded && (counts.orderPendingCodesQuantity ?? 0) > 0 ? <p className={s.note}>{fmt(c.pendingMore, { n: nf.format(counts.orderPendingCodesQuantity ?? 0) })}</p> : null}
    </div>
  );
}
