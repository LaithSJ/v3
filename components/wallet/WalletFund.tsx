"use client";

import { walletFundRequest } from "@/lib/analytics/gtag";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import Turnstile from "@/components/auth/Turnstile";
import { useTurnstileGate } from "@/components/auth/gate";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { checkoutCall } from "@/lib/checkout/client";
import { formatPrice, USD } from "@/lib/format";
import { routes } from "@/lib/routes";
import { fmt, fmtCount } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { FundData } from "@/lib/wallet/server";
import { AMOUNT, DIGITS, MOBILE, PROOF_MAX_BYTES, PROOF_TYPES, type FundMethod, type Funded, type WalletSummary } from "@/lib/wallet/schemas";
import { StatusBadge } from "./StatusBadge";
import s from "./Fund.module.css";

type T = Dictionary["wallet"]["fund"];
type Errs = Record<string, string>;
type Loaded = Extract<FundData, { state: "ready" }>;

const QUICK = [10, 25, 50, 100, 250];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** A plain-number view of what the customer typed; `error` names the first problem (shown once they have touched the field). */
function parseAmount(raw: string, m: FundMethod | undefined): { value: number | null; error: "errRequired" | "errInvalid" | "errMin" | "errMax" | null } {
  const v = raw.trim();
  if (!v) return { value: null, error: "errRequired" };
  if (!AMOUNT.test(v)) return { value: null, error: "errInvalid" };
  const n = Number(v);
  if (m && n < m.min) return { value: n, error: "errMin" };
  if (m && n > m.max) return { value: n, error: "errMax" };
  return { value: n, error: null };
}

export default function WalletFund({ locale, t, homeLabel, data }: { locale: Locale; t: T; homeLabel: string; data: FundData }) {
  if (data.state === "ready") return <Ready locale={locale} t={t} homeLabel={homeLabel} data={data} />;
  return (
    <Frame t={t} locale={locale} homeLabel={homeLabel}>
      {data.state === "signedOut" ? <SignedOut t={t} locale={locale} /> : <LoadFailed t={t} />}
    </Frame>
  );
}

function Frame({ t, locale, homeLabel, children }: { t: T; locale: Locale; homeLabel: string; children: React.ReactNode }) {
  return (
    <div className={s.page}>
      <div>
        <nav className={s.crumbs} aria-label={t.crumbWallet}>
          <Link href={routes.home(locale)}>{homeLabel}</Link>
          <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
          <Link href={routes.wallet(locale)}>{t.crumbWallet}</Link>
          <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
          <span aria-current="page">{t.metaTitle}</span>
        </nav>
        {children}
      </div>
    </div>
  );
}

function SignedOut({ t, locale }: { t: T; locale: Locale }) {
  const router = useRouter();
  const signIn = useAuthLink("login", { next: routes.walletFund(locale), onSuccess: () => router.refresh() });
  return (
    <div className={s.empty}>
      <span className={s.emptyIc}><Icon name="lock" className="i-lg" /></span>
      <b>{t.signedOut.title}</b>
      <p>{t.signedOut.body}</p>
      <Link {...signIn} className="btn btn-dark btn-sm">{t.signedOut.signIn}</Link>
    </div>
  );
}

function LoadFailed({ t }: { t: T }) {
  const router = useRouter();
  return (
    <div className={s.empty} role="alert">
      <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
      <b>{t.loadError}</b>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => router.refresh()}>{t.retry}</button>
    </div>
  );
}

function Ready({ locale, t, homeLabel, data }: { locale: Locale; t: T; homeLabel: string; data: Loaded }) {
  const { refresh: refreshUser } = useAuth();
  const methods = data.methods;
  const [summary, setSummary] = useState<WalletSummary>(data.summary);

  const [methodId, setMethodId] = useState<string>(methods[0]?.id ?? "");
  const method = methods.find((m) => m.id === methodId) ?? methods[0];
  const [amountRaw, setAmountRaw] = useState("");
  const [touched, setTouched] = useState(false);
  const [mobile, setMobile] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [orderId, setOrderId] = useState("");
  const [binanceId, setBinanceId] = useState("");
  const [errs, setErrs] = useState<Errs>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ funded: Funded; method: FundMethod | undefined; newBalance: number | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const locked = useRef(false); // a second click while a request is on its way is ignored
  const gate = useTurnstileGate();
  const submitRef = useRef<() => void>(() => {});
  const fileInput = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const amount = useMemo(() => parseAmount(amountRaw, method), [amountRaw, method]);
  const money = (n: number) => formatPrice(n, USD, locale);
  const local = (n: number, code: string) => formatPrice(n, { code, rate: 1 }, locale);
  const inEgp = method?.rate ? round2((amount.value ?? 0) * method.rate) : null;
  const total = method && amount.value !== null && !amount.error ? (method.rate ? inEgp : round2(amount.value + method.fee)) : null;
  const totalLabel = total !== null && method ? local(total, method.currency) : null;
  const amountMsg = amount.error ? fmt(t.amount[amount.error], { min: method ? money(method.min) : "", max: method ? money(method.max) : "" }) : null;
  const showAmountError = Boolean(amountMsg) && (touched || Boolean(errs.amount));

  const quick = useMemo(() => QUICK.filter((q) => !method || (q >= method.min && q <= method.max)), [method]);

  const reloadWallet = useCallback(async () => {
    const sum = await checkoutCall<WalletSummary>("GET", "", locale, undefined, "/api/wallet");
    if (sum.data) setSummary(sum.data);
    void refreshUser(); // the header balance
  }, [locale, refreshUser]);

  const pickMethod = (id: string) => {
    setMethodId(id);
    setErrs({});
    setFormError(null);
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setErrs((e) => ({ ...e, proof: "" }));
    if (!(PROOF_TYPES as readonly string[]).includes(file.type)) return setErrs((e) => ({ ...e, proof: t.pay.errFileType }));
    if (file.size > PROOF_MAX_BYTES) return setErrs((e) => ({ ...e, proof: t.pay.errFileSize }));
    setReceipt(file);
  };

  const validate = (): Errs => {
    const e: Errs = {};
    if (!method) return e;
    if (amount.error) e.amount = fmt(t.amount[amount.error], { min: money(method.min), max: money(method.max) });
    if (method.kind === "manual") {
      if (!MOBILE.test(mobile.trim())) e.mobile_number = t.pay.errMobile;
      if (!receipt) e.proof = t.pay.errReceipt;
    } else {
      if (!DIGITS.test(orderId.trim())) e.orderId = t.pay.errDigits;
      if (!DIGITS.test(binanceId.trim())) e.binanceId = t.pay.errDigits;
    }
    return e;
  };

  const submit = async () => {
    if (!method || locked.current) return;
    setTouched(true);
    const e = validate();
    setErrs(e);
    if (Object.keys(e).length) {
      setFormError(t.errors.fields);
      document.getElementById(`fund-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setFormError(null);
    locked.current = true;
    setBusy(true);
    const turnstile = gate.spend();
    let status = 0;
    let json: { ok?: boolean; code?: number; data?: Record<string, unknown> } = {};
    let retryAfter: number | null = null;
    try {
      let res: Response;
      if (method.kind === "manual") {
        const fd = new FormData();
        fd.set("locale", locale);
        fd.set("amount", amountRaw.trim());
        fd.set("mobile_number", mobile.trim());
        if (receipt) fd.set("proof", receipt);
        if (turnstile) fd.set("turnstile_token", turnstile);
        res = await fetch(`/api/wallet/fund/${method.id}`, { method: "POST", body: fd, credentials: "same-origin", cache: "no-store" });
      } else {
        res = await fetch(`/api/wallet/fund/${method.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale, amount: amountRaw.trim(), orderId: orderId.trim(), binanceId: binanceId.trim(), ...(turnstile ? { turnstile_token: turnstile } : {}) }),
          credentials: "same-origin",
          cache: "no-store",
        });
      }
      status = res.status;
      retryAfter = Number(res.headers.get("retry-after")) || null;
      json = (await res.json().catch(() => ({}))) as typeof json;
    } catch {
      status = 0;
    }
    locked.current = false;
    setBusy(false);

    if (status >= 200 && status < 300 && json.ok) {
      const funded = json.data as unknown as Funded;
      walletFundRequest(String(method.id)); // the method only: never an amount, phone number or receipt
      setResult({ funded, method, newBalance: typeof funded.balance === "number" ? funded.balance : null });
      void reloadWallet();
      requestAnimationFrame(() => resultRef.current?.focus());
      return;
    }

    const data = json.data ?? {};
    if (status === 428 && data.turnstile_required === true && typeof data.site_key === "string") {
      gate.require(data.site_key, () => submitRef.current());
      setFormError(t.errors.turnstile);
      return;
    }
    if (status === 401) {
      void refreshUser();
      setFormError(t.errors.signedOut);
      return;
    }
    if (status === 422 && data.fields && typeof data.fields === "object") {
      const next: Errs = {};
      for (const k of Object.keys(data.fields)) {
        next[k] = k === "amount" ? t.amount.errInvalid : k === "mobile_number" ? t.pay.errMobile : k === "proof" ? t.pay.errReceipt : t.pay.errDigits;
      }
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
        : status === 413 ? t.errors.tooLarge
        : status === 403 ? t.errors.blocked
        : code === 30050 ? t.errors.method
        : code === 20004 ? t.errors.binanceNotFound
        : code === 20005 ? t.errors.binanceUsed
        : code === 20007 ? t.errors.binanceBusy
        : t.errors.generic,
    );
  };
  useEffect(() => {
    submitRef.current = () => void submit();
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const reset = () => {
    setResult(null);
    setAmountRaw("");
    setTouched(false);
    setMobile("");
    setReceipt(null);
    setOrderId("");
    setBinanceId("");
    setErrs({});
    setFormError(null);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the number stays selectable on the page */
    }
  };

  // the "check the fields" notice goes away once every field is fixed
  const shownFormError = formError === t.errors.fields && !Object.values(errs).some(Boolean) ? null : formError;
  const pendingLabel = fmtCount(t.balance.pendingCount, summary.pendingCount, locale);

  return (
    <Frame t={t} locale={locale} homeLabel={homeLabel}>
      <header className={s.head}>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </header>

      {/* 1. Balance and what is waiting */}
      <section className={s.balance} aria-labelledby="fund-balance">
        <div className={s.balanceMain}>
          <span className={s.iconCircle}><Icon name="card" className="i-lg" /></span>
          <div>
            <small id="fund-balance">{t.balance.label}</small>
            <b className={`${s.balanceNum} tabular`}>{money(summary.balance)}</b>
            <span className={s.note}>{t.balance.note}</span>
          </div>
        </div>
        <div className={s.pending}>
          <div className={s.pendingHead}>
            <b>{t.balance.pendingTitle}</b>
            <span aria-live="polite">{summary.pendingCount > 0 ? pendingLabel : t.balance.pendingNone}</span>
          </div>
          {summary.pending.length ? (
            <ul className={s.pendingList}>
              {summary.pending.map((p) => (
                <li key={p.id}>
                  <span>{t.history.methods[p.method as keyof T["history"]["methods"]] ?? t.history.otherMethod}</span>
                  <b className="tabular">{money(p.amount)}</b>
                  <StatusBadge status={p.status} label={t.history.statuses[p.status]} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {result ? (
        <ResultCard
          t={t}
          result={result}
          money={money}
          local={local}
          onAnother={reset}
          shopHref={routes.home(locale)}
          historyHref={routes.walletHistory(locale)}
          innerRef={resultRef}
        />
      ) : methods.length === 0 ? (
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="info" className="i-lg" /></span>
          <b>{t.method.none}</b>
          <p>{t.method.noneBody}</p>
        </div>
      ) : (
        <form className={s.layout} onSubmit={onSubmit} noValidate aria-busy={busy}>
          <div className={s.steps}>
            {/* 2. Amount */}
            <section className={s.card} aria-labelledby="fund-amount-h">
              <h2 id="fund-amount-h">{t.amount.title}</h2>
              <p className={s.hint}>{t.amount.hint}</p>
              <div className={s.quick} role="group" aria-label={t.amount.quick}>
                {quick.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`${s.chip} tabular`}
                    aria-pressed={amountRaw === String(q)}
                    onClick={() => {
                      setAmountRaw(String(q));
                      setTouched(true);
                      setErrs((e) => ({ ...e, amount: "" }));
                    }}
                  >
                    {money(q).replace(".00", "")}
                  </button>
                ))}
              </div>
              <label className={s.field} htmlFor="fund-amount">
                <span>{t.amount.custom}</span>
                <span className={`${s.inputWrap} ${showAmountError ? s.bad : ""}`}>
                  <span aria-hidden="true">$</span>
                  <input
                    id="fund-amount"
                    inputMode="decimal"
                    autoComplete="off"
                    dir="ltr"
                    placeholder={t.amount.placeholder}
                    value={amountRaw}
                    aria-invalid={showAmountError}
                    aria-describedby="fund-amount-help fund-amount-err"
                    onChange={(e) => {
                      setAmountRaw(e.target.value.replace(/[^0-9.]/g, "").slice(0, 10));
                      setErrs((x) => ({ ...x, amount: "" }));
                    }}
                    onBlur={() => setTouched(true)}
                  />
                </span>
              </label>
              {method ? <small id="fund-amount-help" className={s.help}>{fmt(t.amount.range, { min: money(method.min), max: money(method.max) })}</small> : null}
              <p id="fund-amount-err" className={s.err} role="alert">{showAmountError ? <><Icon name="alert" className="i-sm" />{amountMsg}</> : null}</p>
            </section>

            {/* 3. Method */}
            <section className={s.card} aria-labelledby="fund-method-h">
              <h2 id="fund-method-h">{t.method.title}</h2>
              <p className={s.hint}>{t.method.hint}</p>
              <div className={s.methods} role="radiogroup" aria-label={t.method.group}>
                {methods.map((m) => {
                  const on = method?.id === m.id;
                  const name = t.method.names[m.id as keyof T["method"]["names"]] ?? m.id;
                  const desc = t.method.descriptions[m.id as keyof T["method"]["descriptions"]];
                  return (
                    <div key={m.id} className={`${s.method} ${on ? s.sel : ""}`}>
                      <label className={s.methodHead}>
                        <input type="radio" name="method" value={m.id} checked={on} onChange={() => pickMethod(m.id)} />
                        <span className={s.radio} aria-hidden="true" />
                        <span className={s.methodTitle}>
                          <b>{name}</b>
                          {desc ? <small>{desc}</small> : null}
                        </span>
                      </label>
                      <dl className={s.facts}>
                        <div><dt>{t.method.fee}</dt><dd>{m.fee > 0 ? money(m.fee) : t.method.feeNone}</dd></div>
                        <div><dt>{t.method.rate}</dt><dd className="tabular" dir="ltr">{m.rate ? `1 USD = ${m.rate} ${m.currency}` : fmt(t.method.paidIn, { currency: m.currency })}</dd></div>
                        <div><dt>{t.method.limits}</dt><dd className="tabular">{money(m.min).replace(".00", "")} – {money(m.max).replace(".00", "")}</dd></div>
                        <div><dt>{t.method.time}</dt><dd>{m.processing === "review" ? t.method.timeReview : t.method.timeVerify}</dd></div>
                      </dl>

                      {on ? (
                        <div className={s.details}>
                          <h3>{t.pay.title}</h3>
                          <div className={s.sendTo}>
                            <span>{m.kind === "binance" ? t.pay.sendToBinance : t.pay.sendTo}</span>
                            <b dir="ltr" className="tabular">{m.payTo}</b>
                            <button type="button" className={s.copy} onClick={() => void copy(m.payTo)}>
                              <Icon name={copied ? "check" : "copy"} className="i-sm" />
                              <span aria-live="polite">{copied ? t.pay.copied : t.pay.copy}</span>
                            </button>
                          </div>
                          {m.kind === "manual" ? (
                            <>
                              <label className={s.field} htmlFor="fund-mobile_number">
                                <span>{t.pay.mobile}</span>
                                <span className={`${s.inputWrap} ${errs.mobile_number ? s.bad : ""}`}>
                                  <input
                                    id="fund-mobile_number"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    dir="ltr"
                                    maxLength={20}
                                    value={mobile}
                                    aria-invalid={Boolean(errs.mobile_number)}
                                    aria-describedby="fund-mobile-help fund-mobile-err"
                                    onChange={(e) => {
                                      setMobile(e.target.value.replace(/[^0-9+\s-]/g, ""));
                                      setErrs((x) => ({ ...x, mobile_number: "" }));
                                    }}
                                  />
                                </span>
                              </label>
                              <small id="fund-mobile-help" className={s.help}>{t.pay.mobileHelp}</small>
                              <p id="fund-mobile-err" className={s.err} role="alert">{errs.mobile_number ? <><Icon name="alert" className="i-sm" />{errs.mobile_number}</> : null}</p>

                              <div className={s.field}>
                                <span id="fund-proof-label">{t.pay.receipt}</span>
                                <div className={`${s.file} ${errs.proof ? s.bad : ""}`}>
                                  <input
                                    ref={fileInput}
                                    id="fund-proof"
                                    className={s.fileInput}
                                    type="file"
                                    accept={PROOF_TYPES.join(",")}
                                    aria-labelledby="fund-proof-label"
                                    aria-describedby="fund-proof-help fund-proof-err"
                                    onChange={(e) => {
                                      onFile(e.target.files?.[0]);
                                      e.target.value = "";
                                    }}
                                  />
                                  <label htmlFor="fund-proof" className="btn btn-ghost btn-sm">{receipt ? t.pay.change : t.pay.choose}</label>
                                  {receipt ? (
                                    <span className={s.fileName}>
                                      <Icon name="check" className="i-sm" />
                                      <span dir="ltr">{receipt.name}</span>
                                      <button type="button" className={s.linkBtn} onClick={() => setReceipt(null)}>{t.pay.remove}</button>
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                              <small id="fund-proof-help" className={s.help}>{t.pay.receiptHelp}</small>
                              <p id="fund-proof-err" className={s.err} role="alert">{errs.proof ? <><Icon name="alert" className="i-sm" />{errs.proof}</> : null}</p>
                            </>
                          ) : (
                            <>
                              <label className={s.field} htmlFor="fund-orderId">
                                <span>{t.pay.orderId}</span>
                                <span className={`${s.inputWrap} ${errs.orderId ? s.bad : ""}`}>
                                  <input id="fund-orderId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={orderId} aria-invalid={Boolean(errs.orderId)} aria-describedby="fund-orderId-help fund-orderId-err"
                                    onChange={(e) => { setOrderId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, orderId: "" })); }} />
                                </span>
                              </label>
                              <small id="fund-orderId-help" className={s.help}>{t.pay.orderIdHelp}</small>
                              <p id="fund-orderId-err" className={s.err} role="alert">{errs.orderId ? <><Icon name="alert" className="i-sm" />{errs.orderId}</> : null}</p>
                              <label className={s.field} htmlFor="fund-binanceId">
                                <span>{t.pay.binanceId}</span>
                                <span className={`${s.inputWrap} ${errs.binanceId ? s.bad : ""}`}>
                                  <input id="fund-binanceId" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={40} value={binanceId} aria-invalid={Boolean(errs.binanceId)} aria-describedby="fund-binanceId-help fund-binanceId-err"
                                    onChange={(e) => { setBinanceId(e.target.value.replace(/\D/g, "")); setErrs((x) => ({ ...x, binanceId: "" })); }} />
                                </span>
                              </label>
                              <small id="fund-binanceId-help" className={s.help}>{t.pay.binanceIdHelp}</small>
                              <p id="fund-binanceId-err" className={s.err} role="alert">{errs.binanceId ? <><Icon name="alert" className="i-sm" />{errs.binanceId}</> : null}</p>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Summary: sticky beside the form on desktop, below it on a phone */}
          <aside className={s.summary} aria-labelledby="fund-summary-h">
            <h2 id="fund-summary-h">{t.summary.title}</h2>
            {method && total !== null && totalLabel ? (
              <dl className={s.rows}>
                <div><dt>{t.summary.amount}</dt><dd className="tabular">{money(amount.value ?? 0)}</dd></div>
                <div><dt>{t.summary.fee}</dt><dd className="tabular">{method.fee > 0 ? money(method.fee) : t.method.feeNone}</dd></div>
                {method.rate ? <div className={s.rate}><dt>{fmt(t.summary.rateLine, { rate: method.rate, currency: method.currency })}</dt></div> : null}
                <div className={s.total}><dt>{method.kind === "manual" ? t.summary.youSend : t.summary.youPay}</dt><dd className="tabular" dir="ltr">{totalLabel}</dd></div>
              </dl>
            ) : (
              <p className={s.hint}>{t.summary.empty}</p>
            )}
            {method ? (
              <ol className={s.next} aria-label={t.summary.stepsTitle}>
                {method.kind === "manual" ? (
                  <>
                    <li>{fmt(t.summary.stepSend, { total: totalLabel ?? local(0, method.currency).replace(/0\.00$/, "…"), to: method.payTo })}</li>
                    <li>{t.summary.stepProof}</li>
                    <li>{t.summary.stepReview}</li>
                  </>
                ) : (
                  <>
                    <li>{t.summary.stepBinance}</li>
                    <li>{t.summary.stepVerify}</li>
                  </>
                )}
              </ol>
            ) : null}
            {gate.siteKey ? (
              <div className={s.turnstile}>
                <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} />
              </div>
            ) : null}
            <p className={s.formErr} role="alert" aria-live="assertive">{shownFormError ? <><Icon name="alert" className="i-sm" />{shownFormError}</> : null}</p>
            <button type="submit" className="btn btn-primary" disabled={busy || !method}>
              {busy ? t.summary.working : method?.kind === "binance" ? t.summary.continueBinance : t.summary.continueManual}
            </button>
          </aside>
        </form>
      )}

      <p className={s.historyLink}>
        <Link href={routes.walletHistory(locale)} className="btn btn-ghost btn-sm">{t.result.history}<Icon name="arrow-right" className={`i-sm ${s.flip}`} /></Link>
      </p>

      {/* 6. Trust and help */}
      <section className={s.trust} aria-labelledby="fund-help-h">
        <h2 id="fund-help-h">{t.help.title}</h2>
        <div className={s.trustGrid}>
          <div>
            <Icon name="shield" className="i-lg" />
            <p>{t.help.secure}</p>
          </div>
          <div>
            <Icon name="clock" className="i-lg" />
            <b>{t.help.timesTitle}</b>
            <p>{t.help.timeReview}</p>
            <p>{t.help.timeVerify}</p>
          </div>
          <div>
            <Icon name="headset" className="i-lg" />
            <b>{t.help.contactTitle}</b>
            <p>{t.help.contactBody}</p>
            <Link href={routes.contact(locale)} className="btn btn-ghost btn-sm">{t.help.contact}</Link>
          </div>
        </div>
      </section>
    </Frame>
  );
}

function ResultCard({
  t, result, money, local, onAnother, shopHref, historyHref, innerRef,
}: {
  t: T;
  result: { funded: Funded; method: FundMethod | undefined; newBalance: number | null };
  money: (n: number) => string;
  local: (n: number, code: string) => string;
  onAnother: () => void;
  shopHref: string;
  historyHref: string;
  innerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { funded } = result;
  const approved = funded.status === "approved";
  return (
    <section className={`${s.card} ${s.result}`} aria-live="polite">
      <div ref={innerRef} tabIndex={-1} className={s.resultBody}>
        <span className={`${s.resultIc} ${approved ? s.done : s.wait}`}><Icon name={approved ? "check" : "clock"} className="i-lg" /></span>
        <h2>{approved ? t.result.approvedTitle : t.result.pendingTitle}</h2>
        <p>
          {approved
            ? fmt(t.result.approvedBody, { amount: money(funded.amount), balance: money(funded.balance ?? result.newBalance ?? 0) })
            : fmt(t.result.pendingBody, { amount: money(funded.amount) })}
        </p>
        <dl className={s.rows}>
          {funded.id ? <div><dt>{t.result.reference}</dt><dd className="tabular" dir="ltr">#{funded.id}</dd></div> : null}
          {funded.chargedAmount && funded.chargedCurrency ? <div><dt>{t.result.sent}</dt><dd className="tabular" dir="ltr">{local(funded.chargedAmount, funded.chargedCurrency)}</dd></div> : null}
        </dl>
        <div className={s.resultActions}>
          <button type="button" className="btn btn-primary" onClick={onAnother}>{t.result.another}</button>
          <Link href={historyHref} className="btn btn-ghost">{t.result.history}</Link>
          <Link href={shopHref} className="btn btn-ghost">{t.result.shop}</Link>
        </div>
      </div>
    </section>
  );
}
