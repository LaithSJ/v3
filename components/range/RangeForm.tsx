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
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { round2 } from "@/lib/topup/label";
import { DIGITS, quoteSchema, type RangeProduct } from "@/lib/range/schemas";
import type { PayData } from "@/lib/topup/server";
import s from "@/components/direct/Direct.module.css";

type T = Dictionary["range"]["product"];
type Errs = Record<string, string>;
type Quote = { state: "idle" } | { state: "loading" } | { state: "error" } | { state: "ok"; amount: string; total: number };

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`).padEnd(16, "0");

/**
 * An open-amount purchase: type any amount inside the product's limits, see the exact price (the API's own quote, never worked
 * out here), pay from the wallet or with Binance Pay, confirm, and land on the order page where the code appears. Nothing is
 * charged until "Confirm and pay"; the browser sends the product, the amount and how it pays, never a price.
 */
export default function RangeForm({ product, pay, locale, t }: { product: RangeProduct; pay: PayData | { state: "error" }; locale: Locale; t: T }) {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const signIn = useAuthLink("login", { onSuccess: () => router.refresh() });
  const nf = useMemo(() => new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 }), [locale]);
  const money = (n: number) => formatPrice(n, USD, locale);
  const cents = product.step < 1;

  const [amountText, setAmountText] = useState("");
  const [touched, setTouched] = useState(false);
  const [quote, setQuote] = useState<Quote>({ state: "idle" });
  const [method, setMethod] = useState<"wallet" | "binance">("wallet");
  const [orderId, setOrderId] = useState("");
  const [binanceId, setBinanceId] = useState("");
  const [errs, setErrs] = useState<Errs>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef("");
  const locked = useRef(false);
  const gate = useTurnstileGate();
  const submitRef = useRef<() => void>(() => {});

  // What was typed, checked the same way the API checks it: a plain number inside the limits, whole or with cents.
  const text = amountText.trim();
  const shapeOk = cents ? /^\d{1,7}(\.\d{1,2})?$/.test(text) : /^\d{1,7}$/.test(text);
  const value = shapeOk ? Number(text) : null;
  const amountError: "errRequired" | "errWhole" | "errCents" | "errMin" | "errMax" | null = !text ? "errRequired" : !shapeOk ? (cents ? "errCents" : "errWhole") : value! < product.min ? "errMin" : value! > product.max ? "errMax" : null;
  const valid = amountError === null;

  // The exact price comes from the API, a moment after typing stops.
  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setQuote({ state: "loading" });
      try {
        const res = await fetch(`/api/ranges/quote?slug=${encodeURIComponent(product.slug)}&amount=${encodeURIComponent(text)}&locale=${locale}`, { credentials: "same-origin", cache: "no-store", signal: ctrl.signal });
        const json = await res.json().catch(() => null);
        const parsed = res.ok && json?.ok ? quoteSchema.safeParse(json.data) : null;
        setQuote(parsed?.success ? { state: "ok", amount: text, total: parsed.data.total } : { state: "error" });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setQuote({ state: "error" });
      }
    }, 300);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [valid, text, product.slug, locale]);

  const total = valid && quote.state === "ok" && quote.amount === text ? quote.total : null;
  const quoting = valid && total === null && quote.state !== "error";
  const ready = pay.state === "ready" ? pay : null;
  const balance = ready?.balance ?? user?.balance ?? 0;
  const binance = ready?.binance ?? null;
  const binanceOk = Boolean(binance && total !== null && total >= 0.01 && total <= binance.max);
  const effective = method === "binance" && binanceOk ? "binance" : "wallet";
  const short = effective === "wallet" && total !== null && ready ? round2(total - balance) : 0;
  const signedIn = user !== null && user !== undefined && pay.state !== "signedOut";

  const quick = useMemo(() => {
    const presets = [10, 25, 50, 100, 250, 500, 1000, 5000, 10000].filter((v) => v > product.min && v < product.max);
    const all = [...new Set([product.min, ...presets, product.max])];
    return all.length > 6 ? [...all.slice(0, 5), all[all.length - 1]] : all;
  }, [product.min, product.max]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (confirming && !d.open) d.showModal();
    if (!confirming && d.open) d.close();
  }, [confirming]);

  const amountMessage = amountError ? fmt(t[amountError], { min: nf.format(product.min), max: nf.format(product.max), currency: product.currency }) : null;
  const showAmountError = Boolean(amountMessage) && (touched || Boolean(errs.amount));

  const validate = (): boolean => {
    const next: Errs = {};
    if (amountError) next.amount = fmt(t[amountError], { min: nf.format(product.min), max: nf.format(product.max), currency: product.currency });
    if (total === null && !amountError) next.amount = t.quoteError;
    if (effective === "binance") {
      if (!DIGITS.test(orderId.trim())) next.orderId = t.pay.errDigits;
      if (!DIGITS.test(binanceId.trim())) next.binanceId = t.pay.errDigits;
    }
    setTouched(true);
    setErrs(next);
    setFormError(Object.keys(next).length ? t.errors.fields : null);
    return Object.keys(next).length === 0;
  };

  const onReview = (e: FormEvent) => {
    e.preventDefault();
    if (!signedIn || busy) return;
    if (validate()) setConfirming(true);
  };

  const submit = async () => {
    if (locked.current || total === null) return;
    locked.current = true;
    setBusy(true);
    setFormError(null);
    if (!key.current) key.current = newKey();
    const turnstile = gate.spend();

    let status = 0;
    let json: { ok?: boolean; code?: number; data?: Record<string, unknown> } = {};
    let retryAfter: number | null = null;
    try {
      const res = await fetch("/api/ranges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale,
          denominationId: product.id,
          amount: text,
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
      const id = (json.data as { orderId?: number } | undefined)?.orderId;
      void refresh(); // the wallet balance changed
      if (id) {
        key.current = "";
        router.push(`/${locale}/order/pending?id=${id}`);
        return; // stay "busy" while the order page loads: no second click
      }
    }
    setBusy(false);
    // A refusal that created no order starts over with a new key; an answer we never saw (offline, 5xx) keeps it so a retry replays.
    if (status >= 400 && status < 500 && status !== 428) key.current = "";
    setConfirming(false);

    const data = json.data ?? {};
    if (status === 428 && data.turnstile_required === true && typeof data.site_key === "string") {
      gate.require(data.site_key, () => submitRef.current());
      setFormError(t.errors.turnstile);
      return;
    }
    if (status === 401) {
      void refresh();
      setFormError(t.errors.signedOut);
      return;
    }
    if (status === 403 && typeof data.cooldownHours === "number") {
      setFormError(fmt(t.errors.cooldown, { h: data.cooldownHours }));
      return;
    }
    if (status === 422 && data.fields && typeof data.fields === "object") {
      const next: Errs = {};
      for (const k of Object.keys(data.fields)) next[k] = k === "orderId" || k === "binanceId" ? t.pay.errDigits : k === "amount" ? t.errors.range : t.errors.fields;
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
        : code === 6002 || code === 6006 || code === 30072 ? t.errors.notBuyable
        : code === 6004 || code === 30071 ? t.errors.range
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

  const copy = async (v: string) => {
    try {
      await navigator.clipboard.writeText(v);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the ID stays selectable on the page */
    }
  };

  const methodLabel = effective === "binance" ? t.pay.binance : t.pay.wallet;
  const valueLabel = valid ? `${product.currency} ${nf.format(value!)}` : "";

  return (
    <form onSubmit={onReview} noValidate data-clarity-mask="True">
      <div className={s.layout}>
        <div className={s.steps}>
          {/* 1. amount */}
          <section className={s.card} aria-labelledby="rg-amount">
            <div className={s.cardHead}><span className={s.stepNo} aria-hidden="true">1</span><h2 id="rg-amount">{t.stepAmount}</h2></div>
            <label className={s.field} htmlFor="rg-amount-input">
              <span>{fmt(t.amountLabel, { currency: product.currency })}</span>
              <span className={`${s.inputWrap} ${showAmountError ? s.bad : ""}`}>
                <span style={{ color: "var(--muted)", fontWeight: 600 }} dir="ltr">{product.currency}</span>
                <input
                  id="rg-amount-input"
                  inputMode={cents ? "decimal" : "numeric"}
                  autoComplete="off"
                  dir="ltr"
                  maxLength={10}
                  value={amountText}
                  placeholder={nf.format(product.min)}
                  aria-invalid={showAmountError}
                  aria-describedby="rg-amount-help rg-amount-err"
                  onChange={(e) => {
                    setAmountText(e.target.value.replace(cents ? /[^\d.]/g : /\D/g, ""));
                    setErrs((x) => ({ ...x, amount: "" }));
                    setFormError(null);
                  }}
                  onBlur={() => setTouched(true)}
                />
              </span>
              <small id="rg-amount-help" className={s.help}>
                {fmt(t.amountHelp, { min: nf.format(product.min), max: nf.format(product.max), currency: product.currency, steps: cents ? t.stepsCents : t.stepsWhole })}
              </small>
              <span id="rg-amount-err" className={s.err} role="alert">{showAmountError ? <><Icon name="alert" className="i-sm" />{errs.amount || amountMessage}</> : null}</span>
            </label>
            {quick.length > 1 ? (
              <div className={s.qtyChips} role="group" aria-label={t.quick} style={{ borderBlockStart: 0, paddingBlockStart: 0, marginBlockStart: 12 }}>
                {quick.map((v) => (
                  <button key={v} type="button" className={s.segBtn} aria-pressed={text === String(v)} onClick={() => { setAmountText(String(v)); setTouched(true); setErrs((x) => ({ ...x, amount: "" })); }}>
                    {nf.format(v)}
                  </button>
                ))}
              </div>
            ) : null}
            <div className={s.qtyBox} aria-live="polite">
              <div className={s.qtyTop} style={{ alignItems: "center" }}>
                <div className={s.qtyIn}>
                  <span className={s.qtyLabel}>{t.youGet}</span>
                  <b style={{ fontSize: 16 }} dir="ltr">{valid ? fmt(t.youGetValue, { currency: product.currency, amount: nf.format(value!) }) : "—"}</b>
                </div>
                <div className={s.qtyOut}>
                  <b className="tabular">{total !== null ? money(total) : "—"}</b>
                  <small>{quoting ? t.quoteLoading : quote.state === "error" && valid ? t.quoteError : t.youPay}</small>
                </div>
              </div>
            </div>
          </section>

          {/* 2. payment */}
          <section className={s.card} aria-labelledby="rg-pay">
            <div className={s.cardHead}><span className={s.stepNo} aria-hidden="true">2</span><h2 id="rg-pay">{t.stepPay}</h2></div>
            <div className={s.payOpts} role="radiogroup" aria-label={t.stepPay}>
              <div className={`${s.opt} ${effective === "wallet" ? s.sel : ""}`}>
                <label className={s.optHead}>
                  <input type="radio" name="rg-method" checked={effective === "wallet"} onChange={() => setMethod("wallet")} />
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
                    <input type="radio" name="rg-method" checked={effective === "binance"} disabled={!binanceOk && total !== null} onChange={() => setMethod("binance")} />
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
                      <label className={s.field} htmlFor="rg-orderId">
                        <span>{t.pay.orderId}</span>
                        <span className={`${s.inputWrap} ${errs.orderId ? s.bad : ""}`}>
                          <input id="rg-orderId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={orderId} aria-invalid={Boolean(errs.orderId)} aria-describedby="rg-orderId-help rg-orderId-err"
                            onChange={(e) => { setOrderId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, orderId: "" })); }} />
                        </span>
                        <small id="rg-orderId-help" className={s.help}>{t.pay.orderIdHelp}</small>
                        <span id="rg-orderId-err" className={s.err} role="alert">{errs.orderId ? <><Icon name="alert" className="i-sm" />{errs.orderId}</> : null}</span>
                      </label>
                      <label className={s.field} htmlFor="rg-binanceId">
                        <span>{t.pay.binanceId}</span>
                        <span className={`${s.inputWrap} ${errs.binanceId ? s.bad : ""}`}>
                          <input id="rg-binanceId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={binanceId} aria-invalid={Boolean(errs.binanceId)} aria-describedby="rg-binanceId-help rg-binanceId-err"
                            onChange={(e) => { setBinanceId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, binanceId: "" })); }} />
                        </span>
                        <small id="rg-binanceId-help" className={s.help}>{t.pay.binanceIdHelp}</small>
                        <span id="rg-binanceId-err" className={s.err} role="alert">{errs.binanceId ? <><Icon name="alert" className="i-sm" />{errs.binanceId}</> : null}</span>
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
          {valid && total !== null ? (
            <>
              <dl className={s.lines}>
                <div><dt>{t.summary.item}</dt><dd>{product.brand.name}</dd></div>
                <div><dt>{t.summary.value}</dt><dd dir="ltr">{valueLabel}</dd></div>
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

      <dialog ref={dialog} className={s.dialog} onClose={() => setConfirming(false)} onCancel={(e) => { if (busy) e.preventDefault(); }} aria-labelledby="rg-confirm-title">
        {valid && total !== null ? (
          <>
            <div className={s.dialogBody}>
              <h2 id="rg-confirm-title">{t.confirm.title}</h2>
              <p>{t.confirm.intro}</p>
              <dl className={s.lines}>
                <div><dt>{t.confirm.item}</dt><dd>{product.brand.name}</dd></div>
                <div><dt>{t.confirm.value}</dt><dd dir="ltr">{valueLabel}</dd></div>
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
