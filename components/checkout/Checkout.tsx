"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import GiftCard from "@/components/ui/GiftCard";
import Icon from "@/components/ui/Icon";
import { useAuthLink, useAuthModal } from "@/components/auth/AuthModalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useCartSync } from "@/components/providers/CartSync";
import { useSite } from "@/components/providers/SiteProvider";
import { checkoutCall } from "@/lib/checkout/client";
import { beginCheckout, gaItem } from "@/lib/analytics/gtag";
import type { MethodSettings, Paid, PayMethod, ServerCart, ServerCartLine } from "@/lib/checkout/schemas";
import { routes } from "@/lib/routes";
import { fmt, fmtCount } from "@/i18n/fmt";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import MethodPanel, { isField, panelWidgets } from "./MethodPanel";
import s from "./Checkout.module.css";

export type CheckoutLabels = {
  t: Dictionary["checkout"];
  regions: Dictionary["regions"];
  currency: Dictionary["currency"];
  trust: Dictionary["trust"];
  a11y: { home: string; increase: string; decrease: string };
};

/** A message with an {amount}-style placeholder where only the number is left-to-right (so "$23.89" stays intact inside Arabic text). */
function withAmount(template: string, value: string, key = "amount"): ReactNode {
  const [before, after = ""] = template.split(`{${key}}`);
  return <>{before}<bdi className="tabular">{value}</bdi>{after}</>;
}

type View = "boot" | "loading" | "ready" | "empty" | "error";
type SettingsState = { state: "loading" | "error" | "ok"; data?: MethodSettings };

/**
 * /checkout. Signed-in customers only. The cart shown is the API's own record of the customer's cart,
 * priced by the API; the browser cart was merged into it after sign-in (CartSyncProvider). Nothing here
 * is a price the browser decides: the pay call sends only the method and the fields the method asked for.
 */
export default function Checkout({ locale, labels }: { locale: Locale; labels: CheckoutLabels }) {
  const { t } = labels;
  const router = useRouter();
  const { user, refresh } = useAuth();
  const modal = useAuthModal();
  const sync = useCartSync();
  const { price, currency } = useSite();

  const [view, setView] = useState<View>("boot");
  const [cart, setCart] = useState<ServerCart | null>(null);
  const [methods, setMethods] = useState<{ state: "loading" | "ok" | "error"; list: PayMethod[] }>({ state: "loading", list: [] });
  const [selected, setSelected] = useState<number | null>(null);
  const [settings, setSettings] = useState<Record<number, SettingsState>>({});
  const [fields, setFields] = useState<Record<string, string>>({});
  const [badFields, setBadFields] = useState<string[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [soldOut, setSoldOut] = useState<Set<number>>(new Set()); // lines the supplier has none of
  const [stockChecking, setStockChecking] = useState(false);
  const [working, setWorking] = useState<number | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const payRef = useRef<HTMLElement>(null);
  const loadId = useRef(0);

  // A guest signs in in the dialog (same `next`); the /login page is only the deep-link fallback behind the links below.
  const checkoutPath = routes.checkout(locale);
  const signInLink = useAuthLink("login", { next: checkoutPath });
  const registerLink = useAuthLink("register", { next: checkoutPath });
  const asked = useRef(false);
  useEffect(() => {
    if (user === null && !asked.current) {
      asked.current = true;
      modal.open("login", { next: checkoutPath });
    }
    if (user) asked.current = false;
  }, [user, modal, checkoutPath]);
  // analytics: begin_checkout once per visit to this page, with the server's lines and subtotal (USD)
  const beganCheckout = useRef(false);
  useEffect(() => {
    if (view !== "ready" || !cart || beganCheckout.current) return;
    const lines = cart.items.filter((l) => l.available && l.unitPrice !== undefined);
    if (!lines.length) return;
    beganCheckout.current = true;
    beginCheckout(
      lines.map((l) => gaItem({ id: l.denominationId, name: l.name ?? "", brandName: l.brand?.name ?? "", categoryName: l.category?.name ?? "", price: l.unitPrice ?? 0, quantity: l.quantity })),
      cart.subtotal,
    );
  }, [view, cart]);

  /** The API no longer accepts the session (the BFF already cleared the cookie): ask who we are, which shows the sign-in prompt. */
  const expired = useCallback(() => void refresh(), [refresh]);

  const showAlert = useCallback((message: string) => {
    setAlert(message);
    requestAnimationFrame(() => alertRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, []);

  /** A failed call: a sign-in that ran out goes to the login page, everything else becomes a message. */
  const failure = useCallback(
    (res: { status: number; message: string | null; retryAfter: number | null }): string => {
      if (res.status === 401) {
        expired();
        return "";
      }
      if (res.status === 0) return t.errors.network;
      if (res.status === 429) return t.errors.tooMany;
      return res.message || t.errors.generic;
    },
    [expired, t],
  );

  const loadSettings = useCallback(
    async (id: number) => {
      setSettings((p) => ({ ...p, [id]: { state: "loading" } }));
      const res = await checkoutCall<MethodSettings>("POST", `/methods/${id}/settings`, locale);
      if (!res.data) {
        setSettings((p) => ({ ...p, [id]: { state: "error" } }));
        return;
      }
      const data = res.data;
      setSettings((p) => ({ ...p, [id]: { state: "ok", data } }));
      setFields((prev) => {
        const next = { ...prev };
        for (const w of data.widgets) if (isField(w) && w.value !== null && next[w.name] === undefined) next[w.name] = w.value;
        return next;
      });
    },
    [locale],
  );

  const loadMethods = useCallback(async () => {
    setMethods((m) => ({ ...m, state: "loading" }));
    const res = await checkoutCall<{ methods: PayMethod[] }>("POST", "/methods", locale);
    if (res.status === 401) return void expired();
    if (res.status === 409) return void setView("empty");
    setMethods(res.data ? { state: "ok", list: res.data.methods } : { state: "error", list: [] });
  }, [locale, expired]);

  /** Show the server's cart (and make the browser cart match it). */
  const applyCart = useCallback(
    (next: ServerCart) => {
      sync.adopt(next);
      setCart(next);
      if (next.items.length === 0) setView("empty");
    },
    [sync],
  );

  const load = useCallback(async () => {
    const id = ++loadId.current;
    setView("loading");
    setAlert(null);
    await sync.settle();
    const res = await checkoutCall<ServerCart>("GET", "/cart", locale);
    if (id !== loadId.current) return;
    if (res.status === 401) return void expired();
    if (!res.data) return void setView("error");
    const before = cart?.items.length ?? 0;
    applyCart(res.data);
    if (before && res.data.items.length < before) setNotice(true);
    if (res.data.items.length === 0) return;
    setView("ready");
    setSettings({});
    await loadMethods();
  }, [sync, locale, expired, applyCart, loadMethods, cart?.items.length]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the checkout starts a fetch and shows its progress
    if (user && sync.ready) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when the account or the first merge changes, not on every render
  }, [user?.id, sync.ready]);

  /** Prices, fees and the wallet check all depend on the cart: ask again after it changes. */
  const afterCartChange = useCallback(
    async (next: ServerCart) => {
      applyCart(next);
      if (next.items.length === 0) return;
      setSettings({});
      await loadMethods();
      if (selected !== null) void loadSettings(selected);
    },
    [applyCart, loadMethods, loadSettings, selected],
  );

  const remove = async (line: ServerCartLine) => {
    if (working !== null) return;
    setWorking(line.denominationId);
    setAlert(null);
    const res = await checkoutCall<ServerCart>("DELETE", `/cart/items/${line.denominationId}`, locale);
    setWorking(null);
    setSoldOut((p) => { const n = new Set(p); n.delete(line.denominationId); return n; });
    if (res.data) await afterCartChange(res.data);
    else {
      const msg = failure(res);
      if (msg) showAlert(msg);
    }
  };

  const choose = (m: PayMethod) => {
    if (m.disabled || soldOut.size > 0) return; // an out-of-stock item has to be removed first
    setSelected(m.id);
    setAlert(null);
    if (!settings[m.id] || settings[m.id].state === "error") void loadSettings(m.id);
  };

  const method = methods.list.find((m) => m.id === selected) ?? null;
  const current = selected !== null ? settings[selected] : undefined;
  const totals = current?.data?.totals ?? null;
  const subtotal = cart?.subtotal ?? 0;
  const total = totals ? totals.total : subtotal;
  const fees = totals && totals.fees > 0 ? totals : null;
  const canPay = !!cart?.canCheckout && !busy && view === "ready" && soldOut.size === 0 && !stockChecking;

  // Ask the live stock of every line when the page opens (and when the lines change), so a sold-out item is marked BEFORE the customer pays.
  // An answer that does not come back in time counts as unknown: buying stays possible and the pay step checks again.
  const stockKey = cart ? cart.items.filter((l) => l.available && l.slug).map((l) => `${l.denominationId}:${l.slug}`).join(",") : "";
  useEffect(() => {
    if (!stockKey) return;
    const ctrl = new AbortController();
    let stale = false; // the lines changed (or the page closed) while asking: drop this answer
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the check starts when the lines change
    setStockChecking(true);
    void Promise.all(
      stockKey.split(",").map(async (pair) => {
        const [id, slug] = [Number(pair.split(":")[0]), pair.slice(pair.indexOf(":") + 1)];
        try {
          const r = await fetch(`/api/stock/${encodeURIComponent(slug)}?locale=${locale}`, { cache: "no-store", signal: ctrl.signal });
          const d = r.ok ? ((await r.json()) as { inStock?: boolean }) : null;
          return d?.inStock === false ? id : null;
        } catch {
          return null;
        }
      }),
    ).then((out) => {
      clearTimeout(timer);
      if (stale) return;
      setSoldOut(new Set(out.filter((x): x is number => x !== null)));
      setStockChecking(false);
    });
    return () => {
      stale = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [stockKey, locale]);

  const pay = async () => {
    if (!canPay) return;
    setAlert(null);
    if (!method || method.disabled) {
      payRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return showAlert(t.pay.pickOne);
    }
    if (current?.state !== "ok" || !current.data) return showAlert(t.pay.settingsError);
    const asked = current.data.widgets.filter(isField).filter((w) => !w.disabled);
    const missing = asked.filter((w) => w.required && !(fields[w.name] ?? "").trim());
    if (missing.length) {
      setBadFields(missing.map((w) => w.name));
      return showAlert(fmt(t.pay.required, { field: missing[0].label }));
    }
    setBadFields([]);

    const sent: Record<string, string> = {};
    for (const w of asked) if ((fields[w.name] ?? "").trim()) sent[w.name] = fields[w.name].trim();

    setBusy(true);
    const res = await checkoutCall<Paid>("POST", "/pay", locale, { methodId: method.id, fields: sent });
    if (res.data) {
      sync.clear();
      if (res.data.orderId) router.push(`/${locale}/order/pending?id=${res.data.orderId}`);
      else if (res.data.gatewayUrl) window.location.assign(res.data.gatewayUrl);
      return; // stay "busy" while the browser navigates
    }
    setBusy(false);
    if (res.status === 409) return void load();
    if (res.code === 30032 && cart) {
      // the API refused before charging: a line is out of stock at the supplier. Ask the live stock of each line to mark which one.
      const asked = cart.items.filter((l) => l.available && l.slug);
      const answers = await Promise.all(
        asked.map((l) =>
          fetch(`/api/stock/${encodeURIComponent(l.slug ?? "")}?locale=${locale}`, { cache: "no-store" })
            .then((r) => (r.ok ? (r.json() as Promise<{ inStock?: boolean }>) : null))
            .catch(() => null),
        ),
      );
      setSoldOut(new Set(asked.filter((_, i) => answers[i]?.inStock === false).map((l) => l.denominationId)));
      showAlert(t.errors.outOfStock);
    } else {
      const msg = failure(res);
      if (msg) showAlert(msg);
    }
    // A failed attempt can leave the API's cart marked as failed; put the same lines back so the customer can retry.
    if (res.status !== 401 && res.status !== 0 && cart) {
      const lines = cart.items.filter((l) => l.available).map((l) => ({ denominationId: l.denominationId, quantity: l.quantity }));
      await checkoutCall<ServerCart>("POST", "/cart", locale, { replace: true, items: lines });
      void loadMethods();
      if (selected !== null) void loadSettings(selected);
    }
  };

  // ---- pieces --------------------------------------------------------------------------------------------------

  // the store header, nav and footer stay (the page lives inside the normal layout); this strip only shows where the customer is
  const header = (
    <div className={s.stepsBar}>
      <div className="container">
        <ol className={s.progress} aria-label={t.stepsLabel}>
          <li className={s.done}>
            <a href={routes.home(locale)} onClick={(e) => { e.preventDefault(); router.push(routes.home(locale)); }}>
              <span><Icon name="check" className="i-xs" /></span>{t.steps.cart}
            </a>
          </li>
          <li className={s.cur} aria-current="step"><span>2</span>{t.steps.checkout}</li>
          <li><span>3</span>{t.steps.codes}</li>
        </ol>
      </div>
    </div>
  );

  const shell = (body: ReactNode) => (
    <div className={s.page} data-clarity-mask="True">
      {header}
      {body}
    </div>
  );

  if (user === null) {
    return shell(
      <div className={s.state}>
        <div>
          <Icon name="user" className="i-lg" />
          <b style={{ display: "block", margin: "10px 0 4px", color: "var(--ink)", font: "650 20px var(--display)" }}>{t.guest.title}</b>
          <p style={{ margin: "0 0 18px" }}>{t.guest.body}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Link {...signInLink} className="btn btn-dark btn-sm">{t.guest.signIn}</Link>
            <Link {...registerLink} className="btn btn-ghost btn-sm">{t.guest.register}</Link>
          </div>
        </div>
      </div>,
    );
  }

  if (view === "boot" || view === "loading" || user === undefined) {
    return shell(
      <div className={s.state} role="status">
        <div>
          <div className={s.spin} />
          {t.loading}
        </div>
      </div>,
    );
  }

  if (view === "error") {
    return shell(
      <div className={s.state}>
        <div>
          <Icon name="alert" className="i-lg" />
          <p style={{ margin: "10px 0 16px" }}>{t.loadError}</p>
          <button type="button" className="btn btn-dark btn-sm" onClick={() => void load()}>{t.retry}</button>
        </div>
      </div>,
    );
  }

  if (view === "empty" || !cart || cart.items.length === 0) {
    return shell(
      <div className={`container ${s.main}`}>
        <div className={s.empty}>
          <span className={s.emptyIc}><Icon name="bag" className="i-lg" /></span>
          <b>{t.empty.title}</b>
          <p>{t.empty.body}</p>
          <Link href={`${routes.home(locale)}#bestsellers`} className="btn btn-dark btn-sm">{t.empty.cta}</Link>
        </div>
      </div>,
    );
  }

  const lines = cart.items;
  const regionName = (code: string | null | undefined) => (code ? ((labels.regions as Record<string, string>)[code] ?? code) : null);
  const termsParts = t.terms.split(/(\{terms\}|\{refund\})/).map((part, i) =>
    part === "{terms}" ? <Link key={i} href={routes.site(locale, "terms")}>{t.termsLink}</Link>
      : part === "{refund}" ? <Link key={i} href={routes.site(locale, "refund")}>{t.refundLink}</Link>
      : part,
  );
  const payLabel: ReactNode = busy ? t.button.busy : withAmount(t.button.pay, price(total));
  const showUsdNote = currency.code !== "USD";
  const usd = (n: number) => `$${n.toFixed(2)}`;

  const payButton = (
    <button type="button" className={`btn btn-primary ${s.pay}`} onClick={() => void pay()} disabled={!canPay} aria-disabled={!canPay}>
      <Icon name="lock" className="i-sm" />
      <span>{payLabel}</span>
    </button>
  );

  return shell(
    <div className={s.main}>
      <div className="container">
        <button type="button" className={s.sumToggle} aria-expanded={summaryOpen} aria-controls="co-aside" onClick={() => setSummaryOpen((o) => !o)}>
          <span><Icon name="bag" className="i-sm" />{summaryOpen ? t.summary.hide : t.summary.show}<Icon name="chevron-down" className={`i-sm ${s.chev}`} /></span>
          <b className="tabular">{price(total)}</b>
        </button>

        <div className={s.grid}>
          <div>
            <div className={s.title}>
              <h1>{t.title}</h1>
              {user ? <p className={s.signedIn}><Icon name="user" className="i-sm" /><span>{fmt(t.signedInAs, { email: user.email })}</span></p> : null}
            </div>

            {alert ? (
              <div ref={alertRef} className={s.alert} role="alert">
                <Icon name="alert" />
                <div>{alert}</div>
              </div>
            ) : null}
            {notice ? <div className={s.notice} role="status"><Icon name="info" /><div>{t.items.changed}</div></div> : null}

            {/* 1. Items */}
            <section className={`${s.sec} ${cart.canCheckout ? s.ok : ""}`}>
              <header className={s.secH}>
                <span className={s.num}>1</span>
                <div>
                  <h2>{t.items.title}</h2>
                  <p>{fmtCount(t.items.sub, cart.itemCount, locale)}{stockChecking ? ` · ${t.items.checkingStock}` : ""}</p>
                </div>
                <Link href={`${routes.home(locale)}#bestsellers`} className={s.edit}>{t.items.addMore}</Link>
              </header>
              <div className={s.secB}>
                <div className={s.items}>
                  {lines.map((l) => {
                    const region = regionName(l.region);
                    const isWorking = working === l.denominationId;
                    const out = soldOut.has(l.denominationId);
                    if (!l.available || l.unitPrice === undefined || !l.brand || !l.category) {
                      return (
                        <div key={l.denominationId} className={`${s.item} ${isWorking ? s.working : ""}`}>
                          <div className={s.gone}>
                            <div className={s.goneT}><Icon name="alert" className="i-sm" />{l.name ?? ""} · {t.items.unavailable}</div>
                            <div className={s.goneH}>{t.items.unavailableHelp}</div>
                          </div>
                          <button type="button" className={s.rm} onClick={() => void remove(l)}>{t.items.remove}</button>
                        </div>
                      );
                    }
                    return (
                      <div key={l.denominationId} className={`${s.item} ${isWorking ? s.working : ""} ${out ? s.itemOut : ""}`}>
                        <div><GiftCard brandSlug={l.brand.slug} brandName={l.brand.name} categorySlug={l.category.slug} faceValue={l.faceValue ?? null} image={l.image} seed={l.slug} /></div>
                        <div>
                          <div className={s.itemN}>{l.name}</div>
                          <div className={s.itemM}>
                            {region ? <span className="region"><Icon name="globe" />{region}</span> : null}
                            <span>{t.items.digital}</span>
                            <span>{withAmount(t.items.each, price(l.unitPrice), "price")}</span>
                          </div>
                          {out ? (
                            <div className={s.outTag}><Icon name="alert" className="i-sm" /><b>{t.items.outOfStock}</b></div>
                          ) : null}
                        </div>
                        <div className={s.itemR}>
                          <div className={s.itemPr}>
                            <b className="tabular">{price(l.lineTotal ?? l.unitPrice * l.quantity)}</b>
                            {l.unitPriceBeforeDiscount ? <s className="tabular">{price(l.unitPriceBeforeDiscount * l.quantity)}</s> : null}
                          </div>
                          <div className={s.itemAct}>
                            {out ? null : <span className={`${s.qtyRo} tabular`} title={fmt(t.items.qtyLabel, { n: l.quantity })}>× {l.quantity}</span>}
                            {out ? null : (
                              <Link href={routes.product(locale, l.slug ?? "")} className={s.iconBtn} aria-label={t.items.change} title={t.items.change}>
                                <Icon name="edit" className="i-sm" />
                              </Link>
                            )}
                            <button type="button" className={`${s.iconBtn} ${s.iconDanger}`} aria-label={t.items.remove} title={t.items.remove} onClick={() => void remove(l)}>
                              <Icon name="trash" className="i-sm" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 2. Payment */}
            <section ref={payRef} className={`${s.sec} ${method ? s.ok : ""}`}>
              <header className={s.secH}>
                <span className={s.num}>2</span>
                <div>
                  <h2>{t.pay.title}</h2>
                  <p>{t.pay.sub}</p>
                </div>
              </header>
              <div className={s.secB}>
                {methods.state === "loading" ? (
                  <div className={s.panelLoad} role="status" aria-label={t.pay.loadingMethods}>
                    <div className={s.skel} /><div className={s.skel} /><div className={s.skel} />
                  </div>
                ) : methods.state === "error" ? (
                  <div className={s.fieldErr + " " + s.on}>
                    <Icon name="alert" className="i-sm" />{t.pay.methodsError}{" "}
                    <button type="button" className={s.edit} onClick={() => void loadMethods()}>{t.retry}</button>
                  </div>
                ) : methods.list.length === 0 ? (
                  <p>{t.pay.noMethods}</p>
                ) : (
                  <>
                  {soldOut.size > 0 ? <p className={s.blockedNote}><Icon name="alert" className="i-sm" />{t.pay.blockedByStock}</p> : null}
                  <div className={s.opts} role="radiogroup" aria-label={t.pay.groupLabel}>
                    {methods.list.map((m) => {
                      const locked = m.disabled || soldOut.size > 0;
                      const on = selected === m.id && !locked;
                      const st = settings[m.id];
                      const sub: ReactNode = m.disabled
                        ? m.msg || t.pay.off
                        : m.balance != null ? withAmount(t.pay.balance, price(m.balance)) : m.balanceLabel ? withAmount(t.pay.balance, m.balanceLabel) : null;
                      return (
                        <div key={m.id} className={`${s.optWrap} ${on ? s.sel : ""} ${locked ? s.off : ""}`}>
                          <label className={s.opt}>
                            <input type="radio" name="pay" value={m.id} checked={on} disabled={locked} onChange={() => choose(m)} />
                            <span className={s.radio} />
                            <span className={s.optL}>
                              <b>{m.name}</b>
                              {sub ? <small>{sub}</small> : null}
                              {m.disabled && m.kycRejectionReasons?.length ? <small>{m.kycRejectionReasons.map((r) => r.replace(/_/g, " ")).join(", ")}</small> : null}
                            </span>
                            {m.disabled ? <span className={s.optR}><span className={`${s.tag} ${s.tagOff}`}>{t.pay.off.replace(/\.$/, "")}</span></span> : null}
                          </label>
                          {m.balance != null && m.balance < total ? (
                            <p className={s.lowBal}>
                              <Icon name="info" className="i-sm" />
                              {t.pay.lowBalance}{" "}
                              <Link href={routes.walletFund(locale)}>{t.pay.addFunds}</Link>
                            </p>
                          ) : null}
                          {on ? (
                            st?.state === "ok" && st.data ? (
                              <MethodPanel widgets={panelWidgets(st.data.widgets)} fields={fields} bad={badFields} onField={(name, v) => { setFields((f) => ({ ...f, [name]: v })); setBadFields([]); }} />
                            ) : st?.state === "error" ? (
                              <div className={s.panelErr}>
                                <Icon name="alert" className="i-sm" />{t.pay.settingsError}
                                <button type="button" className={s.edit} onClick={() => void loadSettings(m.id)}>{t.retry}</button>
                              </div>
                            ) : (
                              <div className={s.panelLoad} role="status" aria-label={t.pay.settingsLoading}><div className={s.skel} /></div>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  </>
                )}
              </div>
            </section>

            <div className={s.placeM}>
              {payButton}
              <p className={s.terms}>{termsParts}</p>
            </div>
          </div>

          {/* Summary */}
          <aside className={`${s.aside} ${summaryOpen ? s.open : ""}`} id="co-aside">
            <div className={s.card}>
              <h3>{t.summary.title} <small>{fmtCount(t.summary.items, cart.itemCount, locale)}</small></h3>
              <div className={s.csItems}>
                {lines.filter((l) => l.available && l.brand && l.category && l.unitPrice !== undefined).map((l) => (
                  <div key={l.denominationId} className={s.csItem}>
                    <div>
                      <GiftCard brandSlug={l.brand!.slug} brandName={l.brand!.name} categorySlug={l.category!.slug} faceValue={l.faceValue ?? null} image={l.image} seed={l.slug} />
                      {l.quantity > 1 ? <span className={s.q}>{l.quantity}</span> : null}
                    </div>
                    <div><b>{l.name}</b><small className="tabular">{[regionName(l.region), `${l.quantity} × ${price(l.unitPrice ?? 0)}`].filter(Boolean).join(" · ")}</small></div>
                    <span className={`${s.pr} tabular`}>{price(l.lineTotal ?? 0)}</span>
                  </div>
                ))}
              </div>
              <div className={s.lines}>
                <div><span>{t.summary.subtotal}</span><span className="tabular">{price(subtotal)}</span></div>
                {fees ? <div><span>{fees.feesLabel || ""}</span><span className="tabular">{price(fees.fees)}</span></div> : null}
              </div>
              <div className={s.tot}><span>{t.summary.total}</span><b className="tabular">{price(total)}</b></div>
              {showUsdNote ? <p className={s.usd}>{withAmount(t.summary.chargedUsd, usd(total))}</p> : null}
              {payButton}
              <p className={s.terms}>{termsParts}</p>
            </div>
            <ul className={s.trust}>
              {([[0, "zap"], [1, "shield"], [3, "headset"]] as const).map(([i, icon]) => (
                <li key={i}><Icon name={icon} /><div><b>{labels.trust[i].title}</b><span>{labels.trust[i].body}</span></div></li>
              ))}
            </ul>
          </aside>
        </div>
      </div>

      {/* Mobile pay bar */}
      <div className={s.bar}>
        <div><small>{t.summary.total}</small><b className="tabular">{price(total)}</b></div>
        <button type="button" className="btn btn-primary" onClick={() => void pay()} disabled={!canPay}>
          <Icon name="lock" className="i-sm" />{busy ? t.button.busy : t.summary.payNow}
        </button>
      </div>

      {busy ? (
        <div className={s.modal} role="dialog" aria-modal="true" aria-labelledby="co-proc">
          <div className={s.modalBox}>
            <div className={s.spin} />
            <h3 id="co-proc">{t.processing.title}</h3>
            <p>{t.processing.body}</p>
            <div className={s.modalNote}><Icon name="lock" className="i-sm" />{t.secure}</div>
          </div>
        </div>
      ) : null}
    </div>,
  );
}

