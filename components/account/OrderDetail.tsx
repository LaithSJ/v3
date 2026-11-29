"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ProgressSteps from "@/components/order/ProgressSteps";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { checkoutCall } from "@/lib/checkout/client";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { useCodeReveal } from "@/lib/order/useCodeReveal";
import StepUpPrompt from "@/components/order/StepUpPrompt";
import type { AccountOrder, DisplayStatus } from "@/lib/account/orders";
import type { OrderInfo } from "@/lib/order/schemas";
import type { TopupOrder } from "@/lib/topup/schemas";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Orders.module.css";

type T = Dictionary["account"]["orders"];
type Live = { kind: "card"; info: OrderInfo } | { kind: "topup"; order: TopupOrder };

const ltr = { dir: "ltr" as const, translate: "no" as const };
const MASK = (v: string) => v.replace(/[A-Za-z0-9]/g, "•");
const PLACEHOLDER = "•••• •••• ••••";

/** First five seconds apart, then thirty, and give up after fifteen minutes (the full order page keeps going). */
const FAST_MS = 5000;
const SLOW_MS = 30_000;
const FAST_FOR = 3 * 60_000;
const GIVE_UP = 15 * 60_000;

export const isActive = (st: DisplayStatus) => st === "processing" || st === "waiting";

/** The same reading of an order as the full order page: a "pending" order whose payment succeeded is already being prepared. */
function liveStatus(l: Live): DisplayStatus {
  if (l.kind === "topup") {
    const st = l.order.status;
    return st === "completed" ? "ready" : st === "failed" ? "failed" : st === "refunded" ? "refunded" : "processing";
  }
  const o = l.info.order;
  return o.orderCompleted ? "ready" : o.orderFailed ? "failed" : o.orderRefunded ? "refunded" : o.orderPrecessing || (o.orderPending && l.info.payment.status === "success") ? "processing" : "waiting";
}

/** Where the progress strip stands: the current step, or the step an ended order stopped at. */
function progressOf(st: DisplayStatus, topup: boolean): { step: number; stopped: number | null } {
  switch (st) {
    case "ready": return { step: 4, stopped: null };
    case "processing": return { step: 2, stopped: null };
    case "waiting": return { step: 1, stopped: null };
    case "failed": return { step: 0, stopped: topup ? 2 : 1 };
    default: return { step: 0, stopped: 2 };
  }
}

/** A time as hours:minutes. The order read sends the server's clock without a zone ("Y-m-d H:i:s"), so the zone of the order's own
 * timestamp (`createdAt`, which has one) is applied: every time on the panel then reads in the visitor's own clock. */
function clock(value: string | null | undefined, locale: Locale, zone: string): string | null {
  if (!value) return null;
  const d = new Date(`${value.replace(" ", "T")}${/[zZ]|[+-]\d\d:\d\d$/.test(value) ? "" : zone}`);
  return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat(intlLocale(locale), { hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

/**
 * The right-hand panel of "My orders" for one order. The header, facts and total come from the list row (instant); the live
 * status, progress times and (for gift cards) the codes come from the same reads the full order page uses. An order that is still
 * in progress refreshes itself; a finished one is read once.
 */
export default function OrderDetail({ item, locale, t, onStatus, onBack }: { item: AccountOrder; locale: Locale; t: T; onStatus: (item: AccountOrder, status: DisplayStatus) => void; onBack: () => void }) {
  const d = t.detail;
  const [live, setLive] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  const report = useRef(onStatus);
  useEffect(() => {
    report.current = onStatus;
  });
  const reported = useRef<DisplayStatus>(item.status);
  const topup = item.type === "topup";

  const fetchLive = useCallback(async (): Promise<Live | null> => {
    if (topup) {
      const r = await checkoutCall<{ order: TopupOrder }>("GET", `/orders/${encodeURIComponent(item.number)}`, locale, undefined, "/api/topups");
      return r.ok && r.data ? { kind: "topup", order: r.data.order } : null;
    }
    const r = await checkoutCall<OrderInfo>("GET", `/info?id=${item.orderId}`, locale, undefined, "/api/order");
    return r.ok && r.data ? { kind: "card", info: r.data } : null;
  }, [topup, item.number, item.orderId, locale]);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const tick = async () => {
      const l = document.hidden ? null : await fetchLive();
      if (stop) return;
      if (l) {
        setLive(l);
        setFailed(false);
        const st = liveStatus(l);
        if (st !== reported.current) {
          reported.current = st;
          report.current(item, st);
        }
        if (!isActive(st)) return;
      } else if (!document.hidden) {
        setFailed(true);
        return; // a failed read waits for the customer's "try again"
      }
      const waited = Date.now() - started;
      if (waited >= GIVE_UP) return;
      timer = setTimeout(tick, waited < FAST_FOR ? FAST_MS : SLOW_MS);
    };
    void tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [fetchLive, item, attempt]);

  const status = live ? liveStatus(live) : item.status;
  const { step, stopped } = progressOf(status, topup);
  const tl = live?.kind === "card" ? live.info.timeline : null;
  const zone = item.createdAt?.match(/(?:Z|[+-]\d\d:\d\d)$/)?.[0] ?? "";
  const times = [clock(tl?.placed ?? item.createdAt, locale, zone), clock(tl?.paid, locale, zone), clock(tl?.codes, locale, zone), clock(tl?.ready, locale, zone)];
  const shownKey = topup ? item.number : `#${item.orderId}`;
  const placed = item.createdAt ? new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt)) : "";
  const message = status === "ready" ? (topup ? d.messages.readyTopup : null) : d.messages[status];
  const fields = live?.kind === "topup" ? live.order.fields ?? [] : [];

  return (
    <section className={s.detail} aria-label={d.panel}>
      <button type="button" className={s.back} onClick={onBack}>
        <Icon name="chevron-right" className={`i-sm ${s.backIc}`} />{d.back}
      </button>

      <header className={s.dHead}>
        <span className={s.art}><span>{item.brand ? <GiftCard brandSlug={item.brand.slug} brandName={item.brand.name} image={item.brand.image} seed={item.number} sizes="64px" /> : null}</span></span>
        <div className={s.dTitle}>
          <h2>{item.title}</h2>
          <p>{t.types[item.type]}{item.detail ? ` · ${detailLine(item, t)}` : ""}</p>
        </div>
        <span className={`${s.chip} ${s[status]}`} aria-live="polite">{t.status[status]}</span>
      </header>

      <ProgressSteps
        variant="bar"
        label={d.progress}
        step={step}
        stopped={stopped}
        steps={[{ icon: "check", label: d.steps.placed, time: times[0] }, { icon: "lock", label: d.steps.payment, time: times[1] }, { icon: "key", label: d.steps.preparing, time: times[2] }, { icon: "zap", label: d.steps.ready, time: times[3] }]}
      />
      {message ? <p className={`${s.dNote} ${status === "failed" ? s.noteBad : ""}`}>{message}</p> : null}
      {isActive(status) && !failed ? <p className={s.live}><i className={s.pulse} />{d.live}</p> : null}
      {failed ? (
        <p className={s.dNote} role="alert">
          {d.error}{" "}
          <button type="button" className={s.linkBtn} onClick={() => { setFailed(false); setAttempt((a) => a + 1); }}>{d.retry}</button>
        </p>
      ) : null}

      <dl className={s.facts}>
        <div>
          <dt>{d.facts.number}</dt>
          <dd>
            <span {...ltr}>{shownKey}</span>
            <button
              type="button"
              className={s.copyMini}
              aria-label={d.facts.copy}
              onClick={() => { void navigator.clipboard?.writeText(topup ? item.number : String(item.orderId)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}
            >
              <Icon name={copied ? "check" : "copy"} className="i-sm" />
            </button>
            <span className="sr-only" aria-live="polite">{copied ? d.facts.copied : ""}</span>
          </dd>
        </div>
        <div><dt>{d.facts.placed}</dt><dd>{placed}</dd></div>
        <div><dt>{d.facts.paidWith}</dt><dd>{item.paymentMethod}</dd></div>
        <div><dt>{d.facts.total}</dt><dd className="tabular" {...ltr}>{formatPrice(item.total, USD, locale)}</dd></div>
      </dl>

      {fields.length ? (
        <div className={s.block}>
          <h3>{d.topup.title}</h3>
          <dl className={s.facts}>
            {fields.map((f, i) => <div key={i}><dt>{f.label}</dt><dd {...ltr}>{f.value}</dd></div>)}
          </dl>
        </div>
      ) : null}

      {!topup && item.orderId ? <Codes key={item.orderId} orderId={item.orderId} title={item.title} locale={locale} t={t} status={status} /> : null}

      <div className={s.actions}>
        <Link href={topup ? routes.directOrder(locale, item.number) : routes.order(locale, item.orderId ?? 0)} className="btn btn-primary btn-sm">
          {d.open}<Icon name="arrow-right" className="i-sm flip" />
        </Link>
        <Link href={routes.contact(locale)} className="btn btn-ghost btn-sm"><Icon name="headset" className="i-sm" />{d.help}</Link>
      </div>
    </section>
  );
}

/** The row's detail line as a sentence ("USD 137 code", "60 UC to ID 5551234"). */
export function detailLine(o: AccountOrder, t: T): string {
  if (o.type === "range") return fmt(t.rangeDetail, { value: o.detail });
  if (o.type === "topup" && o.target) return fmt(t.topupTo, { detail: o.detail, id: o.target });
  return o.detail;
}

/** The codes of a delivered gift card or open-amount order: masked by default, shown or copied through the one-time reveal. */
function Codes({ orderId, title, locale, t, status }: { orderId: number; title: string; locale: Locale; t: T; status: DisplayStatus }) {
  const c = t.detail.codes;
  const ready = status === "ready";
  const { codes, counts, ready: count, revealing, error, shown, copied, toggle, toggleAll, copy, proof } = useCodeReveal({ orderId, locale, enabled: ready, errorText: c.error });
  if (!ready) return null;
  if (!counts.loaded) return <div className={s.block}><h3>{c.title}</h3><p className={s.dNote}>{c.preparing}</p></div>;
  if (count === 0) return <div className={s.block}><h3>{c.title}</h3><p className={s.dNote}>{c.waiting}</p></div>;
  const allShown = shown.size >= count;
  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <h3>{count > 1 ? c.titleMany : c.title}</h3>
        {count > 1 ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleAll(count)} disabled={revealing}>
            <Icon name={allShown ? "eye-off" : "eye"} className="i-sm" />{allShown ? c.hideAll : c.revealAll}
          </button>
        ) : null}
      </div>
      {error ? <p className={s.noteBad} role="alert">{error}</p> : null}
      <StepUpPrompt proof={proof} t={c.stepUp} />
      <ul className={s.codes}>
        {Array.from({ length: count }, (_, i) => {
          const x = codes[i];
          const visible = shown.has(i) && !!x;
          return (
            <li key={i} className={s.code}>
              <div className={s.codeMain}>
                {count > 1 ? <small>{x?.codeDenominationName ?? title}</small> : null}
                <code className={visible ? s.revealed : s.masked} {...ltr}>{visible ? x.codeCardNumber : x ? MASK(x.codeCardNumber) : PLACEHOLDER}</code>
                {x?.codeSerialNumber ? <small>{c.serial}: <span {...ltr}>{visible ? x.codeSerialNumber : MASK(x.codeSerialNumber)}</span></small> : null}
                {x?.codeExpiryDate ? <small>{c.expires}: <span {...ltr}>{x.codeExpiryDate}</span></small> : null}
              </div>
              <div className={s.codeAct}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggle(i)} disabled={revealing} aria-pressed={visible}>
                  <Icon name={visible ? "eye-off" : "eye"} className="i-sm" />{visible ? c.hide : c.reveal}
                </button>
                <button type="button" className="btn btn-dark btn-sm" onClick={() => void copy(i, "code")} disabled={revealing || !visible}>
                  <Icon name={copied === i ? "check" : "copy"} className="i-sm" />{copied === i ? c.copied : c.copy}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className={s.safe}><Icon name="lock" className="i-sm" />{c.safe}</p>
    </div>
  );
}
