"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatPrice, USD } from "@/lib/format";
import { gaItem, once, purchase } from "@/lib/analytics/gtag";
import { routes } from "@/lib/routes";
import { itemLabel } from "@/lib/topup/label";
import { orderOnlySchema, type OrderStatus, type TopupOrder } from "@/lib/topup/schemas";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Direct.module.css";

type T = Dictionary["direct"]["order"];

const FINAL: OrderStatus[] = ["completed", "failed", "refunded"];
const POLL_MS = 3000;
const MAX_POLLS = 90; // about four and a half minutes, then we stop and say so

/** The status of one top-up. It re-reads the order every few seconds until it is delivered, failed or refunded. */
export default function OrderView({ initial, locale, t, supportHref }: { initial: TopupOrder; locale: Locale; t: T; supportHref: string }) {
  const [order, setOrder] = useState(initial);
  const [stopped, setStopped] = useState(false);
  const { refresh } = useAuth();
  const polls = useRef(0);
  const live = !FINAL.includes(order.status) && !stopped;
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);
  const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—");

  useEffect(() => {
    if (FINAL.includes(order.status)) {
      void refresh(); // the balance may have changed (a refund, for example)
      return;
    }
    if (stopped) return;
    const id = setTimeout(async () => {
      polls.current += 1;
      try {
        const res = await fetch(`/api/topups/orders/${encodeURIComponent(order.number)}?locale=${locale}`, { credentials: "same-origin", cache: "no-store" });
        const json = await res.json().catch(() => null);
        const parsed = res.ok && json?.ok ? orderOnlySchema.safeParse(json.data) : null;
        if (parsed?.success) setOrder(parsed.data.order);
      } catch {
        /* offline for a moment: try again on the next tick */
      }
      if (polls.current >= MAX_POLLS) setStopped(true);
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [order.status, order.number, locale, stopped, refresh]);

  // analytics: one `purchase` when the top-up is delivered (fresh orders only, once per order number in this browser). No player id, no account fields.
  useEffect(() => {
    if (order.status !== "completed" || order.currency.toUpperCase() !== "USD" || !(order.price > 0)) return;
    const at = Date.parse(order.completedAt ?? order.createdAt ?? "");
    if (Number.isFinite(at) && Math.abs(Date.now() - at) > 48 * 3600 * 1000) return;
    const qty = Math.max(1, order.quantity);
    once(`ga_purchase_${order.number}`, () => purchase(order.number, order.price, [gaItem({ id: `topup-${order.brand?.slug ?? "item"}`, name: order.name ?? "Direct top-up", brandName: order.brand?.name ?? "", categoryName: "Direct top-up", price: order.price / qty, quantity: qty })]), "local");
  }, [order.status, order.number, order.currency, order.price, order.quantity, order.name, order.brand, order.completedAt, order.createdAt]);

  const st = order.status;
  const tone = st === "completed" ? "ok" : st === "failed" ? "bad" : st === "refunded" ? "ref" : "spin";
  const icon = st === "completed" ? "check" : st === "failed" ? "alert" : st === "refunded" ? "refresh" : "clock";
  const stepIndex = st === "pending" ? 0 : st === "processing" ? 1 : 2;
  const steps = [t.status.pending, t.status.processing, st === "failed" ? t.status.failed : st === "refunded" ? t.status.refunded : t.status.completed];

  return (
    <>
      <section className={s.statusCard} aria-labelledby="ord-title" data-clarity-mask="True">
        <div className={s.statusTop}>
          <span className={`${s.statusIc} ${s[tone]} ${live ? s.spin : ""}`} aria-hidden="true"><Icon name={live ? "refresh" : icon} className="i-lg" /></span>
          <div>
            <h1 id="ord-title" aria-live="polite">{t.headline[st]}</h1>
            <p>{stopped && !FINAL.includes(st) ? t.stopped : t.body[st]}</p>
            {live ? <span className={s.live}>{t.watching}</span> : null}
          </div>
        </div>
        <ol className={s.timeline} aria-label={t.status[st]}>
          {steps.map((label, i) => {
            const cls = i < stepIndex ? s.done : i === stepIndex ? (st === "failed" ? s.fail : FINAL.includes(st) ? s.done : s.on) : "";
            return <li key={label} className={`${cls} ${i <= stepIndex ? s.on : ""}`} aria-current={i === stepIndex ? "step" : undefined}>{label}</li>;
          })}
        </ol>
        <div className={s.actions}>
          {order.brand ? <Link href={routes.directBrand(locale, order.brand.slug)} className="btn btn-primary">{t.again}</Link> : null}
          <Link href={routes.topups(locale)} className="btn btn-ghost">{t.all}</Link>
          {st === "failed" || st === "refunded" ? <Link href={supportHref} className="btn btn-ghost">{t.support}</Link> : null}
        </div>
      </section>

      <section className={s.details} aria-labelledby="ord-details" data-clarity-mask="True">
        <h2 id="ord-details">{t.details}</h2>
        <dl className={s.lines}>
          <div><dt>{t.crumbOrder}</dt><dd dir="ltr">{order.number}</dd></div>
          {order.brand ? <div><dt>{t.brand}</dt><dd>{order.brand.name}</dd></div> : null}
          {order.name ? <div><dt>{t.item}</dt><dd>{itemLabel({ name: order.name, faceValue: null, faceUnit: null }, nf)}</dd></div> : null}
          {order.quantity > 1 ? <div><dt>{t.quantity}</dt><dd>{nf.format(order.quantity)}</dd></div> : null}
          {(order.fields ?? []).map((f) => <div key={f.label}><dt>{f.label}</dt><dd dir="ltr">{f.value}</dd></div>)}
          <div><dt>{t.total}</dt><dd className="tabular">{formatPrice(order.price, USD, locale)}</dd></div>
          <div><dt>{t.placed}</dt><dd>{when(order.createdAt)}</dd></div>
          {order.completedAt ? <div><dt>{t.delivered}</dt><dd>{when(order.completedAt)}</dd></div> : null}
        </dl>
      </section>
    </>
  );
}
