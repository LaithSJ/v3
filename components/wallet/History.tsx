"use client";

import { useState, useSyncExternalStore } from "react";
import Icon from "@/components/ui/Icon";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { FundItem, FundPage } from "@/lib/wallet/schemas";
import { StatusBadge } from "./StatusBadge";
import s from "./Fund.module.css";

type T = Dictionary["wallet"]["fund"];

const noop = () => () => {};

/**
 * The customer's fund requests: a table on a desktop, cards on a phone (the other one is display:none, so a screen reader
 * hears each request once). "Details" opens the row in place. Old ClvrPay rows read "ClvrPay (discontinued)".
 */
export default function History({
  t, locale, page, busy, error, onPage, money, local, hideHead = false,
}: {
  t: T;
  locale: Locale;
  page: FundPage;
  busy: boolean;
  error: boolean;
  onPage: (p: number) => void;
  money: (n: number) => string;
  local: (n: number, code: string) => string;
  /** The page already shows the title (the history page's own heading). */
  hideHead?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  // dates are shown in the visitor's own time zone, which the server does not know: UTC until the page is in the browser
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const dateFmt = new Intl.DateTimeFormat(intlLocale(locale), { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: inBrowser ? undefined : "UTC" });
  const when = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "");
  const methodName = (m: string) => t.history.methods[m as keyof T["history"]["methods"]] ?? t.history.otherMethod;
  const detail = (r: FundItem) =>
    r.chargedAmount && r.chargedCurrency
      ? fmt(t.history.chargedAs, { amount: local(r.chargedAmount, r.chargedCurrency), rate: r.rate ?? "", currency: r.chargedCurrency })
      : t.history.noCharge;

  const detailsId = (id: number) => `fund-detail-${id}`;
  const toggle = (id: number) => setOpen((o) => (o === id ? null : id));

  const Details = ({ r }: { r: FundItem }) => (
    <div className={s.rowDetail} id={detailsId(r.id)}>
      <p>{t.history.notes[r.status]}</p>
      <p dir="auto">{detail(r)}</p>
      <p>
        <span>{t.history.reference}: </span>
        <b dir="ltr" className="tabular">{r.reference}</b>
      </p>
    </div>
  );

  return (
    <section className={s.history} id="fund-history" aria-labelledby={hideHead ? undefined : "fund-history-h"} aria-label={hideHead ? t.history.title : undefined} aria-busy={busy}>
      {hideHead ? null : (
        <div className={s.historyHead}>
          <div>
            <h2 id="fund-history-h">{t.history.title}</h2>
            <p className={s.hint}>{t.history.sub}</p>
          </div>
        </div>
      )}

      {error ? (
        <p className={s.formErr} role="alert"><Icon name="alert" className="i-sm" />{t.history.loadError}</p>
      ) : null}

      {page.items.length === 0 ? (
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="receipt" className="i-lg" /></span>
          <b>{t.history.empty}</b>
          <p>{t.history.emptyBody}</p>
        </div>
      ) : (
        <>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t.history.date}</th>
                  <th scope="col">{t.history.method}</th>
                  <th scope="col">{t.history.reference}</th>
                  <th scope="col" className={s.num}>{t.history.amount}</th>
                  <th scope="col">{t.history.status}</th>
                  <th scope="col"><span className="sr-only">{t.history.details}</span></th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((r) => (
                  <HistoryRow key={r.id} r={r} when={when} methodName={methodName} money={money} t={t} open={open === r.id} onToggle={() => toggle(r.id)} details={<Details r={r} />} />
                ))}
              </tbody>
            </table>
          </div>

          <ul className={s.cards}>
            {page.items.map((r) => (
              <li key={r.id} className={s.histCard}>
                <div className={s.histTop}>
                  <b>{methodName(r.method)}</b>
                  <StatusBadge status={r.status} label={t.history.statuses[r.status]} />
                </div>
                <div className={s.histMid}>
                  <span className="tabular">{money(r.amount)}</span>
                  <small>{when(r.createdAt)}</small>
                </div>
                <button type="button" className={s.linkBtn} aria-expanded={open === r.id} aria-controls={detailsId(r.id)} onClick={() => toggle(r.id)}>
                  {open === r.id ? t.history.hide : t.history.details}
                </button>
                {open === r.id ? <Details r={r} /> : null}
              </li>
            ))}
          </ul>

          {page.pages > 1 ? (
            <nav className={s.pager} aria-label={t.history.pageLabel}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy || page.page <= 1} onClick={() => onPage(page.page - 1)}>{t.history.prev}</button>
              <span aria-live="polite">{fmt(t.history.page, { n: page.page, p: page.pages })}</span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy || page.page >= page.pages} onClick={() => onPage(page.page + 1)}>{t.history.next}</button>
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}

function HistoryRow({
  r, when, methodName, money, t, open, onToggle, details,
}: {
  r: FundItem;
  when: (iso: string | null) => string;
  methodName: (m: string) => string;
  money: (n: number) => string;
  t: T;
  open: boolean;
  onToggle: () => void;
  details: React.ReactNode;
}) {
  return (
    <>
      <tr>
        <td>{when(r.createdAt)}</td>
        <td>{methodName(r.method)}</td>
        <td dir="ltr" className="tabular">{r.reference}</td>
        <td className={`${s.num} tabular`}>{money(r.amount)}</td>
        <td><StatusBadge status={r.status} label={t.history.statuses[r.status]} /></td>
        <td>
          <button type="button" className={s.linkBtn} aria-expanded={open} aria-controls={`fund-detail-${r.id}`} onClick={onToggle}>
            {open ? t.history.hide : t.history.details}
          </button>
        </td>
      </tr>
      {open ? (
        <tr className={s.detailRow}>
          <td colSpan={6}>{details}</td>
        </tr>
      ) : null}
    </>
  );
}
