"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import Turnstile from "@/components/auth/Turnstile";
import { useTurnstileGate } from "@/components/auth/gate";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { fmt } from "@/i18n/fmt";
import { itemLabel, round2 } from "@/lib/topup/label";
import { DIGITS, type TopupItem, type TopupPage } from "@/lib/topup/schemas";
import type { PayData } from "@/lib/topup/server";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Direct.module.css";

type T = Dictionary["direct"]["brand"];
type Errs = Record<string, string>;
type Pay = PayData | { state: "error" };

/** A fresh one-time key per attempt; the API replays the first order if the same key arrives twice. */
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`).padEnd(16, "0");

/**
 * One brand's top-up: (region, server,) amount, the account details the supplier asks for, payment, a summary and a confirmation
 * step before any money moves. The browser sends the product, the details, a quantity and how it pays; the API works out the
 * price from its own database. Nothing is charged until "Confirm and pay".
 */
export default function TopupForm({ page, pay, locale, t }: { page: TopupPage; pay: Pay; locale: Locale; t: T }) {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const signIn = useAuthLink("login", { onSuccess: () => router.refresh() });
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);
  const money = (n: number) => formatPrice(n, USD, locale);

  const { brand, regions, items } = page;
  const [regionId, setRegionId] = useState<number | null>(regions[0]?.id ?? null);
  const subs = regions.find((r) => r.id === regionId)?.subBrands ?? [];
  const [subId, setSubId] = useState<number | null>(null);
  const activeSub = subs.length ? (subs.find((x) => x.id === subId)?.id ?? subs[0].id) : null;

  const visible = useMemo(
    () => items.filter((i) => (regions.length === 0 || i.regionId === null || i.regionId === regionId) && (subs.length === 0 || i.subBrandId === null || i.subBrandId === activeSub)),
    [items, regions.length, regionId, subs.length, activeSub],
  );
  const [pickedId, setPickedId] = useState<number | null>(items.length === 1 ? items[0].id : null);
  const selected: TopupItem | null = visible.find((i) => i.id === pickedId) ?? null;
  const fieldSource = selected ?? visible[0] ?? items[0];

  // What is typed in the quantity box; the number used is always clamped to 1..max (so "", "0" and "9999" never break the total).
  // The box is in what the customer receives (coins, diamonds...), in steps of the pack size; `qty` is the pack count the API takes.
  const pack = selected?.unitsPerPack ?? 1;
  const [qtyText, setQtyText] = useState(String(items.length === 1 ? items[0].minQuantity * items[0].unitsPerPack : 1));
  const qty = selected ? Math.min(Math.max(selected.minQuantity, Math.round((parseInt(qtyText, 10) || 0) / pack) || selected.minQuantity), selected.maxQuantity) : 1;
  const [values, setValues] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<"wallet" | "binance">("wallet");
  const [orderId, setOrderId] = useState("");
  const [binanceId, setBinanceId] = useState("");
  const [errs, setErrs] = useState<Errs>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef<string>("");
  const locked = useRef(false);
  const gate = useTurnstileGate();
  const submitRef = useRef<() => void>(() => {});

  const total = selected ? round2(selected.price * qty) : null;
  // quick picks in the unit the customer is buying (coins, diamonds...): the minimum, then round pack counts inside the supplier's range
  const quick = selected ? [...new Set([selected.minQuantity, ...[5, 10, 25, 50, 100, 250, 500].filter((v) => v > selected.minQuantity && v <= selected.maxQuantity)])].slice(0, 6) : [];
  const ready = pay.state === "ready" ? pay : null;
  const balance = ready?.balance ?? user?.balance ?? 0;
  const binance = ready?.binance ?? null;
  const binanceOk = Boolean(binance && total !== null && total >= 0.01 && total <= binance.max);
  const effective = method === "binance" && binanceOk ? "binance" : "wallet";
  const short = effective === "wallet" && total !== null && ready ? round2(total - balance) : 0;
  const signedIn = user !== null && user !== undefined && pay.state !== "signedOut";

  // The native dialog follows `confirming` (it traps focus and closes on Escape).
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (confirming && !d.open) d.showModal();
    if (!confirming && d.open) d.close();
  }, [confirming]);

  const validate = (): boolean => {
    const next: Errs = {};
    if (!selected) next.item = "required";
    for (const f of fieldSource.fields) if (!(values[f.key] ?? "").trim()) next[f.key] = fmt(t.fieldRequired, { field: f.label });
    if (effective === "binance") {
      if (!DIGITS.test(orderId.trim())) next.orderId = t.pay.errDigits;
      if (!DIGITS.test(binanceId.trim())) next.binanceId = t.pay.errDigits;
    }
    setErrs(next);
    setFormError(next.item ? t.noAmount : Object.keys(next).length ? t.errors.fields : null);
    return Object.keys(next).length === 0;
  };

  const onReview = (e: FormEvent) => {
    e.preventDefault();
    if (!signedIn || busy) return;
    if (validate()) setConfirming(true);
  };

  const submit = async () => {
    if (locked.current || !selected) return;
    locked.current = true;
    setBusy(true);
    setFormError(null);
    if (!key.current) key.current = newKey();
    const turnstile = gate.spend();
    const fields: Record<string, string> = {};
    for (const f of selected.fields) fields[f.key] = (values[f.key] ?? "").trim();

    let status = 0;
    let json: { ok?: boolean; code?: number; data?: Record<string, unknown> } = {};
    let retryAfter: number | null = null;
    try {
      const res = await fetch("/api/topups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale,
          denominationId: selected.id,
          fields,
          quantity: qty,
          paymentMethod: effective,
          idempotencyKey: key.current,
          ...(effective === "binance" ? { orderId: orderId.trim(), binanceId: binanceId.trim() } : {}),
          ...(turnstile ? { turnstile_token: turnstile } : {}),
        }),
        credentials: "same-origin",
        cache: "no-store",
      });
      status = res.status;
      retryAfter = Number(res.headers.get("retry-after")) || null;
      json = (await res.json().catch(() => ({}))) as typeof json;
    } catch {
      status = 0;
    }
    locked.current = false;

    if (status >= 200 && status < 300 && json.ok) {
      const number = (json.data as { order?: { number?: string } } | undefined)?.order?.number;
      void refresh(); // the wallet balance changed
      if (number) {
        key.current = "";
        router.push(routes.directOrder(locale, number));
        return; // stay "busy" while the next page loads: no second click
      }
    }
    setBusy(false);
    // A refusal that created no order starts over with a new key; an answer we never saw (offline, 5xx) keeps it so a retry replays.
    if (status >= 400 && status < 500 && status !== 428) key.current = "";

    const data = json.data ?? {};
    if (status === 428 && data.turnstile_required === true && typeof data.site_key === "string") {
      setConfirming(false);
      gate.require(data.site_key, () => submitRef.current());
      setFormError(t.errors.turnstile);
      return;
    }
    setConfirming(false);
    if (status === 401) {
      void refresh();
      setFormError(t.errors.signedOut);
      return;
    }
    if (status === 422 && data.fields && typeof data.fields === "object") {
      const next: Errs = {};
      for (const k of Object.keys(data.fields)) next[k] = k === "orderId" || k === "binanceId" ? t.pay.errDigits : t.errors.fields;
      setErrs(next);
      setFormError(t.errors.fields);
      return;
    }
    if (status === 429) {
      const m = retryAfter ? Math.ceil(retryAfter / 60) : 0;
      setFormError(m > 1 ? fmt(t.errors.tooMany, { m }) : t.errors.tooManyNow);
      return;
    }
    const code = json.code ?? 0;
    setFormError(
      status === 0 ? t.errors.unavailable
        : code === 6005 ? t.errors.insufficient
        : code === 6011 ? t.errors.player
        : code === 6002 || code === 6003 || code === 6006 ? t.errors.notBuyable
        : code === 30062 ? t.errors.blocked
        : code === 20004 ? t.errors.binanceNotFound
        : code === 20005 ? t.errors.binanceUsed
        : code === 20007 ? t.errors.binanceBusy
        : t.errors.generic,
    );
  };
  useEffect(() => {
    submitRef.current = () => void submit();
  });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the ID stays selectable on the page */
    }
  };

  const setValue = (k: string, v: string) => {
    setValues((x) => ({ ...x, [k]: v }));
    setErrs((x) => ({ ...x, [k]: "" }));
  };
  const itemName = selected ? itemLabel(selected, nf) : "";
  const methodLabel = effective === "binance" ? t.pay.binance : t.pay.wallet;

  return (
    <form onSubmit={onReview} noValidate data-clarity-mask="True">
      <div className={s.layout}>
        <div className={s.steps}>
          {/* 1. amount */}
          <section className={s.card} aria-labelledby="tp-amount">
            <div className={s.cardHead}><span className={s.stepNo} aria-hidden="true">1</span><h2 id="tp-amount">{t.stepAmount}</h2></div>
            {regions.length > 0 ? (
              <>
                <span className={s.segLabel} id="tp-region">{t.region}</span>
                <div className={s.seg} role="group" aria-labelledby="tp-region">
                  {regions.map((r) => (
                    <button key={r.id} type="button" className={s.segBtn} aria-pressed={r.id === regionId} onClick={() => { setRegionId(r.id); setSubId(null); setPickedId(null); }}>{r.name}</button>
                  ))}
                </div>
              </>
            ) : null}
            {subs.length > 0 ? (
              <>
                <span className={s.segLabel} id="tp-sub">{t.subBrand}</span>
                <div className={s.seg} role="group" aria-labelledby="tp-sub">
                  {subs.map((x) => (
                    <button key={x.id} type="button" className={s.segBtn} aria-pressed={x.id === activeSub} onClick={() => { setSubId(x.id); setPickedId(null); }}>{x.name}</button>
                  ))}
                </div>
              </>
            ) : null}
            {visible.length ? (
              <div className={s.amounts} role="radiogroup" aria-label={t.amount} aria-describedby={errs.item ? "tp-item-err" : undefined}>
                {visible.map((i) => {
                  const on = i.id === selected?.id;
                  return (
                    <button
                      key={i.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={s.amount}
                      title={i.name}
                      onClick={() => { setPickedId(i.id); setQtyText(String(i.minQuantity * i.unitsPerPack)); setErrs((x) => ({ ...x, item: "" })); setFormError(null); }}
                    >
                      <b>{itemLabel(i, nf)}</b>
                      {i.maxQuantity > i.minQuantity ? <small dir="ltr">{nf.format(i.minQuantity * i.unitsPerPack)} – {nf.format(i.maxQuantity * i.unitsPerPack)}</small> : null}
                      <span className={`${s.amountPrice} tabular`}>{money(i.price)}</span>
                      <span className={s.tick} aria-hidden="true"><Icon name="check" className="i-xs" /></span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className={s.none}>{t.noAmount}</p>
            )}
            <p id="tp-item-err" className={s.err} role="alert">{errs.item ? <><Icon name="alert" className="i-sm" />{t.noAmount}</> : null}</p>
            {selected && selected.maxQuantity > selected.minQuantity ? (
              <div className={s.qtyBox} role="group" aria-labelledby="tp-qty">
                <div className={s.qtyTop}>
                  <div className={s.qtyIn}>
                    <span className={s.qtyLabel} id="tp-qty">{t.quantity}</span>
                    <div className={s.qty}>
                      <button type="button" onClick={() => setQtyText(String((qty - 1) * pack))} disabled={qty <= selected.minQuantity} aria-label="−"><Icon name="minus" className="i-sm" /></button>
                      <input
                        id="tp-qty-input"
                        inputMode="numeric"
                        autoComplete="off"
                        dir="ltr"
                        maxLength={String(selected.maxQuantity * pack).length}
                        value={qtyText}
                        aria-labelledby="tp-qty"
                        onChange={(e) => setQtyText(e.target.value.replace(/\D/g, ""))}
                        onBlur={() => setQtyText(String(qty * pack))}
                        onFocus={(e) => e.target.select()}
                      />
                      <button type="button" onClick={() => setQtyText(String((qty + 1) * pack))} disabled={qty >= selected.maxQuantity} aria-label="+"><Icon name="plus" className="i-sm" /></button>
                    </div>
                    <small className={s.qtyRange}>{fmt(pack > 1 ? t.quantityRangeStep : t.quantityRange, { min: nf.format(selected.minQuantity * pack), max: nf.format(selected.maxQuantity * pack), step: nf.format(pack) })}</small>
                  </div>
                  <div className={s.qtyOut} aria-live="polite">
                    <b className="tabular">{money(round2(selected.price * qty))}</b>
                    <small>{t.summary.total}</small>
                  </div>
                </div>
                {quick.length > 1 ? (
                  <div className={s.qtyChips} role="group" aria-label={t.quantityQuick}>
                    {quick.map((v) => (
                      <button key={v} type="button" className={s.segBtn} aria-pressed={qty === v} onClick={() => setQtyText(String(v * pack))}>
                        {nf.format(v * pack)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* 2. account */}
          <section className={s.card} aria-labelledby="tp-account">
            <div className={s.cardHead}><span className={s.stepNo} aria-hidden="true">2</span><h2 id="tp-account">{t.stepAccount}</h2></div>
            {fieldSource.fields.map((f) => (
              <label key={f.key} className={s.field} htmlFor={`tp-${f.key}`}>
                <span>{f.label}</span>
                <span className={`${s.inputWrap} ${errs[f.key] ? s.bad : ""}`}>
                  {f.type === "select" && f.options ? (
                    <select id={`tp-${f.key}`} value={values[f.key] ?? ""} onChange={(e) => setValue(f.key, e.target.value)} aria-invalid={Boolean(errs[f.key])} aria-describedby={`tp-${f.key}-err`}>
                      <option value="">{t.selectPlaceholder}</option>
                      {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : (
                    <input
                      id={`tp-${f.key}`}
                      value={values[f.key] ?? ""}
                      onChange={(e) => setValue(f.key, e.target.value)}
                      maxLength={120}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      dir="ltr"
                      aria-invalid={Boolean(errs[f.key])}
                      aria-describedby={`tp-${f.key}-err`}
                    />
                  )}
                </span>
                <span id={`tp-${f.key}-err`} className={s.err} role="alert">{errs[f.key] ? <><Icon name="alert" className="i-sm" />{errs[f.key]}</> : null}</span>
              </label>
            ))}
            <p className={s.note}><Icon name="info" className="i-sm" />{t.accountHelp}</p>
          </section>

          {/* 3. payment */}
          <section className={s.card} aria-labelledby="tp-pay">
            <div className={s.cardHead}><span className={s.stepNo} aria-hidden="true">3</span><h2 id="tp-pay">{t.stepPay}</h2></div>
            <div className={s.payOpts} role="radiogroup" aria-label={t.stepPay}>
              <div className={`${s.opt} ${effective === "wallet" ? s.sel : ""}`}>
                <label className={s.optHead}>
                  <input type="radio" name="tp-method" checked={effective === "wallet"} onChange={() => setMethod("wallet")} />
                  <span className={s.radio} aria-hidden="true" />
                  <span className={s.optTitle}>
                    <b>{t.pay.wallet}</b>
                    <small>{ready ? fmt(t.pay.walletBalance, { amount: money(balance) }) : null}</small>
                  </span>
                </label>
                {effective === "wallet" && short > 0 ? (
                  <div className={s.optBody}>
                    <p className={s.short} role="alert">
                      <Icon name="alert" className="i-sm" />
                      {fmt(t.pay.walletShort, { amount: money(short) })}
                      <Link href={routes.walletFund(locale)}>{t.pay.addFunds}</Link>
                    </p>
                  </div>
                ) : null}
              </div>

              {binance ? (
                <div className={`${s.opt} ${effective === "binance" ? s.sel : ""}`}>
                  <label className={s.optHead}>
                    <input type="radio" name="tp-method" checked={effective === "binance"} disabled={!binanceOk && total !== null} onChange={() => setMethod("binance")} />
                    <span className={s.radio} aria-hidden="true" />
                    <span className={s.optTitle}>
                      <b>{t.pay.binance}</b>
                      <small>{total !== null && total > binance.max ? fmt(t.pay.binanceOver, { max: money(binance.max) }) : t.pay.binanceNote}</small>
                    </span>
                  </label>
                  {effective === "binance" && total !== null ? (
                    <div className={s.optBody}>
                      <span className={s.segLabel} style={{ marginBlockStart: 0 }}>{t.pay.sendTo}</span>
                      <div className={s.payTo}>
                        <code>{binance.payTo}</code>
                        <button type="button" className={s.copyBtn} onClick={() => void copy(binance.payTo)}>
                          <Icon name={copied ? "check" : "copy"} className="i-sm" />
                          <span aria-live="polite">{copied ? t.pay.copied : t.pay.copy}</span>
                        </button>
                      </div>
                      <span className={s.help}>{fmt(t.pay.sendExactly, { total: money(total) })}</span>
                      <label className={s.field} htmlFor="tp-orderId">
                        <span>{t.pay.orderId}</span>
                        <span className={`${s.inputWrap} ${errs.orderId ? s.bad : ""}`}>
                          <input id="tp-orderId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={orderId} aria-invalid={Boolean(errs.orderId)} aria-describedby="tp-orderId-help tp-orderId-err"
                            onChange={(e) => { setOrderId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, orderId: "" })); }} />
                        </span>
                        <small id="tp-orderId-help" className={s.help}>{t.pay.orderIdHelp}</small>
                        <span id="tp-orderId-err" className={s.err} role="alert">{errs.orderId ? <><Icon name="alert" className="i-sm" />{errs.orderId}</> : null}</span>
                      </label>
                      <label className={s.field} htmlFor="tp-binanceId">
                        <span>{t.pay.binanceId}</span>
                        <span className={`${s.inputWrap} ${errs.binanceId ? s.bad : ""}`}>
                          <input id="tp-binanceId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={binanceId} aria-invalid={Boolean(errs.binanceId)} aria-describedby="tp-binanceId-help tp-binanceId-err"
                            onChange={(e) => { setBinanceId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, binanceId: "" })); }} />
                        </span>
                        <small id="tp-binanceId-help" className={s.help}>{t.pay.binanceIdHelp}</small>
                        <span id="tp-binanceId-err" className={s.err} role="alert">{errs.binanceId ? <><Icon name="alert" className="i-sm" />{errs.binanceId}</> : null}</span>
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            {gate.siteKey ? (
              <div style={{ marginTop: 14 }}>
                <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} />
              </div>
            ) : null}
            <p className={s.formErr} role="alert" aria-live="assertive">{formError ? <><Icon name="alert" className="i-sm" />{formError}</> : null}</p>
          </section>
        </div>

        {/* summary */}
        <aside className={s.summary} aria-label={t.summary.title}>
          <h2>{t.summary.title}</h2>
          {selected && total !== null ? (
            <>
              <dl className={s.lines}>
                <div><dt>{t.summary.item}</dt><dd>{itemName.replace(/\s+/g, "").toLowerCase() === brand.name.replace(/\s+/g, "").toLowerCase() ? brand.name : `${brand.name} · ${itemName}`}</dd></div>
                {qty > 1 || pack > 1 ? <div><dt>{t.summary.quantity}</dt><dd>{nf.format(qty * pack)}</dd></div> : null}
                {fieldSource.fields.map((f) => (values[f.key] ?? "").trim() ? <div key={f.key}><dt>{f.label}</dt><dd dir="ltr">{values[f.key].trim()}</dd></div> : null)}
                <div><dt>{t.summary.delivery}</dt><dd>{t.summary.deliveryValue}</dd></div>
              </dl>
              <div className={s.total}><span>{t.summary.total}</span><strong className="tabular">{money(total)}</strong></div>
              <p className={s.charge}>{fmt(t.summary.chargedUsd, { amount: money(total) })}</p>
            </>
          ) : (
            <p className={s.none}>{t.summary.empty}</p>
          )}
          {signedIn ? (
            <button type="submit" className={`btn btn-primary ${s.cta}`} disabled={busy || (short > 0 && effective === "wallet")} aria-disabled={busy || (short > 0 && effective === "wallet")}>
              {busy ? t.summary.working : t.summary.continue}
            </button>
          ) : (
            <>
              <Link {...signIn} className={`btn btn-primary ${s.cta}`}>{t.summary.signIn}</Link>
              <p className={s.signInHint}>{t.summary.signInHint}</p>
            </>
          )}
        </aside>
      </div>

      <dialog ref={dialog} className={s.dialog} onClose={() => setConfirming(false)} onCancel={(e) => { if (busy) e.preventDefault(); }} aria-labelledby="tp-confirm-title">
        {selected && total !== null ? (
          <>
            <div className={s.dialogBody}>
              <h2 id="tp-confirm-title">{t.confirm.title}</h2>
              <p>{t.confirm.intro}</p>
              <dl className={s.lines}>
                <div><dt>{t.confirm.brand}</dt><dd>{brand.name}</dd></div>
                <div><dt>{t.confirm.item}</dt><dd>{pack > 1 ? `${itemName} · ${nf.format(qty * pack)}` : `${itemName}${qty > 1 ? ` × ${nf.format(qty)}` : ""}`}</dd></div>
                {fieldSource.fields.map((f) => <div key={f.key}><dt>{f.label}</dt><dd dir="ltr">{(values[f.key] ?? "").trim()}</dd></div>)}
                <div><dt>{t.confirm.payWith}</dt><dd>{methodLabel}</dd></div>
              </dl>
              <div className={s.total}><span>{t.confirm.total}</span><strong className="tabular">{money(total)}</strong></div>
            </div>
            <div className={s.dialogFoot}>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={busy}>{t.confirm.cancel}</button>
              <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>{busy ? t.confirm.paying : t.confirm.confirm}</button>
            </div>
          </>
        ) : null}
      </dialog>
    </form>
  );
}
