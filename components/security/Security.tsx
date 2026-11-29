"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";
import { Alert, OtpInput, PasswordField } from "@/components/auth/Fields";
import { EnrolPanel, RecoveryCodes, type Setup } from "@/components/auth/TwoFactor";
import { passwordScore } from "@/lib/auth/client";
import { isPasskeySupported } from "@/lib/auth/passkey";
import { fmt } from "@/i18n/fmt";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useAuthLink } from "@/components/auth/AuthModalProvider";
import { routes } from "@/lib/routes";
import { addPasskey, secCall } from "@/lib/security/client";
import { securitySchema, type SecurityData } from "@/lib/security/schemas";
import s from "./Security.module.css";

type T = Dictionary["security"];
type Auth = Dictionary["auth"];

/** The Security page: what is protected, then one card per thing the customer can change. Every change goes through /api/security/*. */
export default function Security({ data: first, locale, t, auth, passwordFresh: freshFirst }: { data: SecurityData; locale: Locale; t: T; auth: Auth; /** changed in the last year (worked out on the server, which knows the time) */ passwordFresh: boolean }) {
  const [data, setData] = useState(first);
  const [pwFresh, setPwFresh] = useState(freshFirst);
  // After a change the page re-reads its own data (not the whole route, which would swap in the loading skeleton and wipe the success message)
  const reload = useCallback(async () => {
    try {
      const res = await fetch(`/api/security?locale=${locale}`, { credentials: "same-origin", cache: "no-store" });
      const json = await res.json().catch(() => null);
      const parsed = res.ok && json?.ok ? securitySchema.safeParse(json.data) : null;
      if (parsed?.success) {
        setData(parsed.data);
        const at = parsed.data.passwordChangedAt ? new Date(parsed.data.passwordChangedAt).getTime() : 0;
        setPwFresh(at > 0 && Date.now() - at < 365 * 24 * 3600 * 1000);
      }
    } catch {
      /* keep what is shown */
    }
  }, [locale]);
  const date = useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium" }), [locale]);
  const when = (iso: string | null) => (iso ? date.format(new Date(iso)) : "");

  const methodName = (t.password.methods as Record<string, string>)[data.signInMethod];
  const checks: { key: string; icon: IconName; state: "ok" | "warn" | "na"; title: string; text: string; href?: string }[] = [
    { key: "email", icon: "mail", state: data.emailVerified ? "ok" : "warn", title: t.overview.checks.email.t, text: data.emailVerified ? fmt(t.overview.checks.email.ok, { email: data.email }) : t.overview.checks.email.no },
    { key: "mobile", icon: "phone", state: data.mobileVerified ? "ok" : "warn", title: t.overview.checks.mobile.t, text: data.mobileVerified && data.mobile ? fmt(t.overview.checks.mobile.ok, { mobile: data.mobile }) : t.overview.checks.mobile.no },
    { key: "passkey", icon: "key", state: data.passkeys.length ? "ok" : "warn", title: t.overview.checks.passkey.t, text: data.passkeys.length ? t.overview.checks.passkey.ok : t.overview.checks.passkey.no, href: "#passkeys" },
    data.identity.required
      ? { key: "identity", icon: "shield", state: data.identity.verified ? "ok" : "warn", title: t.overview.checks.identity.t, text: data.identity.verified ? t.overview.checks.identity.ok : t.overview.checks.identity.no, href: "#identity" }
      : { key: "identity", icon: "shield", state: "na", title: t.overview.checks.identity.t, text: t.overview.checks.identity.na },
    data.canChangePassword
      ? { key: "password", icon: "lock", state: pwFresh ? "ok" : "warn", title: t.overview.checks.password.t, text: pwFresh ? fmt(t.overview.checks.password.ok, { when: when(data.passwordChangedAt) }) : t.overview.checks.password.no, href: "#password" }
      : { key: "password", icon: "lock", state: "na", title: t.overview.checks.password.t, text: fmt(t.overview.checks.password.na, { method: methodName }) },
  ];
  const counted = checks.filter((c) => c.state !== "na");
  const done = counted.filter((c) => c.state === "ok").length;
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 100;
  const level = pct >= 80 ? "good" : pct >= 50 ? "mid" : "low";

  return (
    <>
      <section className={`${s.card} ${s.overview}`} aria-labelledby="sec-overview">
        <div className={s.scoreBox}>
          <div className={`${s.ring} ${s[level]}`} style={{ ["--p" as string]: pct }} role="img" aria-label={fmt(t.overview.scoreLabel, { done, total: counted.length })}>
            <b>{done}/{counted.length}</b>
          </div>
          <div className={s.scoreText}>
            <h2 id="sec-overview">{t.overview.title}</h2>
            <p>{t.overview[level]}</p>
          </div>
        </div>
        <ul className={s.checks}>
          {checks.map((c) => (
            <li key={c.key} className={s.check}>
              <span className={`${s.dot} ${s[c.state]}`} aria-hidden="true"><Icon name={c.state === "ok" ? "check" : c.state === "warn" ? "alert" : "info"} className="i-sm" /></span>
              <span><b>{c.title}</b><small>{c.text}</small></span>
              {c.state === "warn" && c.href ? <a href={c.href}>{t.overview.fix}</a> : null}
            </li>
          ))}
        </ul>
      </section>

      <div className={s.cols}>
        <div className={s.stack}>
          <PasswordCard data={data} locale={locale} t={t} auth={auth} when={when} reload={reload} />
          <PasskeysCard data={data} locale={locale} t={t} when={when} reload={reload} />
          {data.twoFactor?.available ? <TwoFactorCard tfState={data.twoFactor} locale={locale} t={t} auth={auth} when={when} reload={reload} /> : null}
        </div>
        <div className={s.stack}>
          <IdentityCard data={data} locale={locale} t={t} />
          <DevicesCard data={data} locale={locale} t={t} reload={reload} />
          <AccountCard data={data} t={t} when={when} methodName={methodName} />
          <section className={s.card} aria-labelledby="sec-tips">
            <h2 id="sec-tips"><span className={s.ic}><Icon name="shield" className="i-sm" /></span>{t.tips.title}</h2>
            <ul className={s.tips}>
              {t.tips.items.map((x) => <li key={x}><Icon name="check" className="i-sm" /><span>{x}</span></li>)}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

// ================================================================================================= password

function PasswordCard({ data, locale, t, auth, when, reload }: { data: SecurityData; locale: Locale; t: T; auth: Auth; when: (iso: string | null) => string; reload: () => Promise<void> }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errs, setErrs] = useState<{ current?: string; next?: string; again?: string }>({});
  const [form, setForm] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState<string | undefined>(undefined);
  const locked = useRef(false);
  const e = t.password.errors;
  const forgotLink = useAuthLink("forgot");

  if (!data.canChangePassword) {
    return (
      <section className={s.card} id="password" aria-labelledby="sec-password">
        <h2 id="sec-password"><span className={s.ic}><Icon name="lock" className="i-sm" /></span>{t.password.title}</h2>
        <div className={`${s.msg} ${s.info}`}><Icon name="info" className="i-sm" /><div><b>{fmt(t.password.social.title, { method: (t.password.methods as Record<string, string>)[data.signInMethod] })}</b><br />{t.password.social.body} <Link {...forgotLink} style={{ textDecoration: "underline", fontWeight: 600 }}>{t.password.social.link}</Link></div></div>
      </section>
    );
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (locked.current) return;
    const next_: typeof errs = {};
    if (!current) next_.current = e.currentEmpty;
    if (!next) next_.next = e.newEmpty;
    else if (next !== again) next_.again = e.mismatch;
    setErrs(next_);
    setForm(null);
    setDone(false);
    if (Object.keys(next_).length) return;

    locked.current = true;
    setBusy(true);
    const res = await secCall("POST", "/password", locale, { currentPassword: current, newPassword: next });
    locked.current = false;
    setBusy(false);

    if (res.ok) {
      setCurrent("");
      setNext("");
      setAgain("");
      setRejected(undefined);
      setDone(true);
      void reload();
      return;
    }
    if (res.status === 401) return setForm(e.signedOut);
    if (res.code === 30085) return setErrs({ current: e.wrong });
    if (res.code === 30086) return setErrs({ next: e.same });
    if (res.code === 20010) {
      const weak = auth.errors.weak as Record<string, string>;
      setRejected(next);
      return setErrs({ next: (res.data.rules ?? []).map((r) => weak[r]).filter(Boolean).join(" ") || e.generic });
    }
    if (res.status === 429) {
      const m = res.data.retryAfter ? Math.ceil(res.data.retryAfter / 60) : 0;
      return setForm(res.code === 30084 ? (m > 1 ? fmt(e.locked, { m }) : e.lockedNow) : e.tooMany);
    }
    setForm(res.status === 0 ? e.unavailable : e.generic);
  };

  const strong = passwordScore(next).score;
  return (
    <section className={s.card} id="password" aria-labelledby="sec-password">
      <div className={s.cardHead}>
        <h2 id="sec-password"><span className={s.ic}><Icon name="lock" className="i-sm" /></span>{t.password.title}</h2>
      </div>
      <p className="lead" style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0", maxWidth: "64ch" }}>{t.password.lead}</p>
      <p style={{ color: "var(--muted)", fontSize: 13, margin: "6px 0 0" }}>{data.passwordChangedAt ? fmt(t.password.lastChanged, { when: when(data.passwordChangedAt) }) : t.password.neverChanged}</p>
      <form className={s.form} onSubmit={submit} noValidate>
        <PasswordField id="sec-pw-current" label={t.password.current} value={current} onChange={(v) => { setCurrent(v); setErrs((x) => ({ ...x, current: undefined })); }} t={auth} error={errs.current} autoComplete="current-password" placeholder={auth.passwordPlaceholder} />
        <PasswordField id="sec-pw-new" label={t.password.new} value={next} onChange={(v) => { setNext(v); setErrs((x) => ({ ...x, next: undefined })); }} t={auth} error={errs.next} autoComplete="new-password" placeholder={auth.passwordCreatePlaceholder} meter rejected={rejected} />
        <PasswordField id="sec-pw-again" label={t.password.confirm} value={again} onChange={(v) => { setAgain(v); setErrs((x) => ({ ...x, again: undefined })); }} t={auth} error={errs.again} autoComplete="new-password" placeholder={auth.passwordCreatePlaceholder} />
        {form ? <Alert>{form}</Alert> : null}
        {done ? <Alert kind="ok">{t.password.done}</Alert> : null}
        <div className={`${s.msg} ${s.warn}`} role="note"><Icon name="info" className="i-sm" /><div><b>{t.password.signOutTitle}</b><br />{t.password.signOutNotice}</div></div>
        <div className={s.actions}>
          <button type="submit" className="btn btn-primary" disabled={busy || (next.length > 0 && strong < 1)}>{busy ? t.password.saving : t.password.save}</button>
        </div>
      </form>
    </section>
  );
}

// ================================================================================================= passkeys

function PasskeysCard({ data, locale, t, when, reload }: { data: SecurityData; locale: Locale; t: T; when: (iso: string | null) => string; reload: () => Promise<void> }) {
  const [supported, setSupported] = useState(true);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [removing, setRemoving] = useState<number | null>(null);
  const e = t.passkeys.errors;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- capability check after hydration
    setSupported(isPasskeySupported());
  }, []);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const out = await addPasskey(locale, name.trim() || fmt(t.passkeys.defaultName, { n: data.passkeys.length + 1 }));
    setBusy(false);
    if ("added" in out) {
      setNaming(false);
      setName("");
      setNote({ kind: "ok", text: t.passkeys.doneAdded });
      return void reload();
    }
    if ("unsupported" in out) return setSupported(false);
    if ("cancelled" in out) return setNote({ kind: "err", text: e.cancelled });
    setNote({ kind: "err", text: out.error.status === 403 ? e.cooldown : out.error.status === 0 ? e.generic : e.failed });
  };

  const rename = async (id: number) => {
    const n = renameTo.trim();
    if (!n || n.length > 60) return setNote({ kind: "err", text: e.nameEmpty });
    setBusy(true);
    const res = await secCall("PATCH", `/passkeys/${id}`, locale, { name: n });
    setBusy(false);
    if (!res.ok) return setNote({ kind: "err", text: e.generic });
    setRenaming(null);
    setNote({ kind: "ok", text: t.passkeys.doneRenamed });
    void reload();
  };

  const remove = async (id: number) => {
    setBusy(true);
    const res = await secCall("DELETE", `/passkeys/${id}`, locale);
    setBusy(false);
    if (!res.ok) return setNote({ kind: "err", text: e.generic });
    setRemoving(null);
    setNote({ kind: "ok", text: t.passkeys.doneRemoved });
    void reload();
  };

  return (
    <section className={s.card} id="passkeys" aria-labelledby="sec-passkeys">
      <div className={s.cardHead}>
        <h2 id="sec-passkeys"><span className={s.ic}><Icon name="key" className="i-sm" /></span>{t.passkeys.title}</h2>
        {supported && !naming ? <button type="button" className="btn btn-primary btn-sm" onClick={() => { setNaming(true); setNote(null); }}><Icon name="plus" className="i-sm" />{t.passkeys.add}</button> : null}
      </div>
      <p className="lead" style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0", maxWidth: "64ch" }}>{t.passkeys.lead}</p>

      {!supported ? <div className={`${s.msg} ${s.warn}`}><Icon name="info" className="i-sm" />{t.passkeys.unsupported}</div> : null}
      {naming ? (
        <form className={s.addRow} onSubmit={(ev) => { ev.preventDefault(); void add(); }}>
          <input id="sec-pk-name" aria-label={t.passkeys.nameLabel} value={name} maxLength={60} placeholder={t.passkeys.namePlaceholder} onChange={(ev) => setName(ev.target.value)} autoComplete="off" />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t.passkeys.adding : t.passkeys.add}</button>
          <button type="button" className="btn btn-ghost" onClick={() => setNaming(false)} disabled={busy}>{t.passkeys.cancel}</button>
        </form>
      ) : null}
      {note ? <div className={`${s.msg} ${note.kind === "ok" ? s.ok : s.err}`} role={note.kind === "ok" ? "status" : "alert"}><Icon name={note.kind === "ok" ? "check" : "alert"} className="i-sm" />{note.text}</div> : null}

      {data.passkeys.length ? (
        <ul className={s.list}>
          {data.passkeys.map((p) => {
            const kind = (t.passkeys.transports as Record<string, string>)[p.transports.find((x) => x in t.passkeys.transports) ?? ""];
            return (
              <li key={p.id} className={s.pk}>
                <span className={s.ic}><Icon name="key" className="i-sm" /></span>
                <span>
                  <b>{p.name}</b>
                  <small>{[kind, fmt(t.passkeys.added, { when: when(p.createdAt) }), p.lastUsedAt ? fmt(t.passkeys.lastUsed, { when: when(p.lastUsedAt) }) : t.passkeys.neverUsed].filter(Boolean).join(" · ")}</small>
                </span>
                <span className={s.pkAct}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setRenaming(p.id); setRenameTo(p.name); setRemoving(null); }} disabled={busy}>{t.passkeys.rename}</button>
                  <button type="button" className={`btn btn-ghost btn-sm ${s.btnDanger}`} onClick={() => { setRemoving(p.id); setRenaming(null); }} disabled={busy}>{t.passkeys.remove}</button>
                </span>
                {renaming === p.id ? (
                  <form className={s.rename} onSubmit={(ev) => { ev.preventDefault(); void rename(p.id); }}>
                    <input aria-label={t.passkeys.nameLabel} value={renameTo} maxLength={60} onChange={(ev) => setRenameTo(ev.target.value)} autoFocus />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{t.passkeys.save}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRenaming(null)}>{t.passkeys.cancel}</button>
                  </form>
                ) : null}
                {removing === p.id ? (
                  <div className={s.confirm} style={{ gridColumn: "1 / -1" }} role="alertdialog" aria-label={fmt(t.passkeys.removeAsk, { name: p.name })}>
                    <span>{fmt(t.passkeys.removeAsk, { name: p.name })}</span>
                    <span className={s.actions} style={{ marginTop: 0 }}>
                      <button type="button" className={`btn btn-ghost btn-sm ${s.btnDanger}`} onClick={() => void remove(p.id)} disabled={busy}>{t.passkeys.removeYes}</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(null)}>{t.passkeys.cancel}</button>
                    </span>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : supported ? (
        <div className={s.emptyBox}><b>{t.passkeys.emptyTitle}</b>{t.passkeys.emptyBody}</div>
      ) : null}
    </section>
  );
}

// ================================================================================================= identity

function IdentityCard({ data, locale, t }: { data: SecurityData; locale: Locale; t: T }) {
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = data.identity;
  const returned = params.get("identity") === "return";
  const status = id.status ?? "none";
  const chipKind = status === "approved" ? "ok" : status === "rejected" ? "bad" : status === "pending" || status === "manual_review" ? "warn" : "na";
  const label = (t.identity.status as Record<string, string>)[status] ?? t.identity.status.none;
  const body = !id.required ? t.identity.notRequired : status === "approved" ? t.identity.bodyApproved : status === "manual_review" ? t.identity.bodyReview : status === "rejected" ? t.identity.bodyRejected : status === "pending" ? t.identity.bodyPending : t.identity.bodyNone;
  const action = status === "rejected" ? t.identity.retry : status === "pending" ? t.identity.resume : t.identity.start;
  const canAct = id.required && !id.verified && status !== "manual_review";

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const here = `${window.location.origin}${routes.security(locale)}`;
    const res = await secCall<{ widgetUrl?: string | null; verified?: boolean }>("POST", "/kyc", locale, { successUrl: `${here}?identity=return`, failedUrl: `${here}?identity=return`, pendingUrl: `${here}?identity=return` });
    const url = res.data.widgetUrl;
    if (res.ok && typeof url === "string" && url.startsWith("https://")) {
      window.location.assign(url);
      return; // stay busy while the other page loads
    }
    setBusy(false);
    setErr(res.status === 503 || res.code === 30091 ? t.identity.errors.unavailable : t.identity.errors.generic);
  };

  return (
    <section className={s.card} id="identity" aria-labelledby="sec-identity">
      <div className={s.cardHead}>
        <h2 id="sec-identity"><span className={s.ic}><Icon name="shield" className="i-sm" /></span>{t.identity.title}</h2>
        {id.required ? <span className={`${s.chip} ${s[chipKind]}`}>{label}</span> : null}
      </div>
      <p className="lead" style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0", maxWidth: "64ch" }}>{t.identity.lead}</p>
      <div className={`${s.msg} ${status === "approved" ? s.ok : status === "rejected" ? s.err : s.info}`}><Icon name={status === "approved" ? "check" : status === "rejected" ? "alert" : "info"} className="i-sm" /><div>{body}</div></div>
      {returned && status !== "approved" ? <div className={`${s.msg} ${s.info}`} role="status"><Icon name="clock" className="i-sm" />{t.identity.returned}</div> : null}
      {id.reasons.length && status === "rejected" ? (
        <ul className={s.tips} aria-label={t.identity.reasonsTitle}>
          {id.reasons.map((r) => <li key={r}><Icon name="alert" className="i-sm" /><span>{(t.identity.reasons as Record<string, string>)[r] ?? t.identity.reasons.other}</span></li>)}
        </ul>
      ) : null}
      {err ? <div className={`${s.msg} ${s.err}`} role="alert"><Icon name="alert" className="i-sm" />{err}</div> : null}
      {canAct ? (
        <div className={s.actions}>
          <button type="button" className="btn btn-primary" onClick={() => void start()} disabled={busy}>{busy ? t.identity.starting : action}</button>
          {id.attempts > 0 ? <small style={{ color: "var(--muted)" }}>{fmt(t.identity.attempts, { n: id.attempts })}</small> : null}
        </div>
      ) : null}
    </section>
  );
}

// ================================================================================================= devices

function DevicesCard({ data, locale, t, reload }: { data: SecurityData; locale: Locale; t: T; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const when = useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" }), [locale]);
  const places = useMemo(() => { try { return new Intl.DisplayNames([locale], { type: "region" }); } catch { return null; } }, [locale]);
  const fail = (status: number) => (status === 429 ? t.devices.errors.tooMany : status === 0 ? t.devices.errors.unavailable : t.devices.errors.generic);

  const go = async () => {
    if (busy) return;
    setBusy(true);
    const res = await secCall("POST", "/sessions", locale);
    setBusy(false);
    setAsking(false);
    if (res.ok) {
      setMsg({ kind: "ok", text: t.devices.done });
      return void reload();
    }
    setMsg({ kind: "err", text: fail(res.status) });
  };

  const signOut = async (id: number) => {
    if (busyId !== null) return;
    setBusyId(id);
    const res = await secCall("DELETE", `/sessions/${id}`, locale);
    setBusyId(null);
    if (res.ok) {
      setMsg({ kind: "ok", text: t.devices.deviceDone });
      return void reload();
    }
    setMsg({ kind: "err", text: fail(res.status) });
  };

  const others = data.sessions.filter((x) => !x.current).length;
  return (
    <section className={s.card} id="devices" aria-labelledby="sec-devices">
      <h2 id="sec-devices"><span className={s.ic}><Icon name="globe" className="i-sm" /></span>{t.devices.title}</h2>
      <p className="lead" style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0", maxWidth: "64ch" }}>{t.devices.lead}</p>
      {msg ? <div className={`${s.msg} ${msg.kind === "ok" ? s.ok : s.err}`} role={msg.kind === "ok" ? "status" : "alert"}><Icon name={msg.kind === "ok" ? "check" : "alert"} className="i-sm" />{msg.text}</div> : null}

      {data.sessions.length ? (
        <ul className={s.list} aria-label={t.devices.list}>
          {data.sessions.map((x) => {
            const name = x.browser && x.platform ? fmt(t.devices.browserOn, { browser: x.browser, platform: x.platform }) : x.browser ?? x.platform ?? t.devices.unknownDevice;
            const place = [x.city, x.country ? places?.of(x.country) ?? x.country : null].filter(Boolean).join(", ");
            return (
              <li key={x.id} className={s.pk}>
                <span className={s.ic}><Icon name={x.deviceType === "mobile" || x.deviceType === "tablet" ? "phone" : "monitor"} className="i-sm" /></span>
                <span>
                  <b>{name}{x.current ? <span className={`${s.chip} ${s.ok}`} style={{ marginInlineStart: 8 }}>{t.devices.thisDevice}</span> : null}</b>
                  <small>{[place || t.devices.unknownPlace, x.ip].filter(Boolean).join(" · ")}</small>
                  <small>{x.createdAt ? fmt(t.devices.signedInVia, { when: when.format(new Date(x.createdAt)), method: t.devices.methods[x.method] }) : ""}{x.lastSeenAt ? ` · ${fmt(t.devices.lastActive, { when: when.format(new Date(x.lastSeenAt)) })}` : ""}</small>
                </span>
                {!x.current ? (
                  <span className={s.pkAct}>
                    <button type="button" className={`btn btn-ghost btn-sm ${s.btnDanger}`} onClick={() => void signOut(x.id)} disabled={busyId !== null}>{busyId === x.id ? t.devices.working : t.devices.signOutDevice}</button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {data.sessions.length > 0 && others === 0 ? <p style={{ color: "var(--muted)", fontSize: 13, margin: "10px 0 0" }}>{t.devices.none}</p> : null}

      {asking ? (
        <div className={s.confirm} role="alertdialog" aria-label={t.devices.ask}>
          <span>{t.devices.ask}</span>
          <span className={s.actions} style={{ marginTop: 0 }}>
            <button type="button" className={`btn btn-ghost btn-sm ${s.btnDanger}`} onClick={() => void go()} disabled={busy}>{busy ? t.devices.working : t.devices.yes}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)} disabled={busy}>{t.devices.cancel}</button>
          </span>
        </div>
      ) : (
        <div className={s.actions}>
          <button type="button" className={`btn btn-ghost ${s.btnDanger}`} onClick={() => { setAsking(true); setMsg(null); }}>{t.devices.button}</button>
        </div>
      )}
    </section>
  );
}

// ================================================================================================= account facts

function AccountCard({ data, t, when, methodName }: { data: SecurityData; t: T; when: (iso: string | null) => string; methodName: string }) {
  const v = (ok: boolean) => <span className={`${s.chip} ${ok ? s.ok : s.warn}`}>{ok ? t.account.verified : t.account.unverified}</span>;
  return (
    <section className={s.card} aria-labelledby="sec-account">
      <h2 id="sec-account"><span className={s.ic}><Icon name="user" className="i-sm" /></span>{t.account.title}</h2>
      <dl className={s.facts}>
        <div><dt>{t.account.email}</dt><dd><span dir="ltr">{data.email}</span>{v(data.emailVerified)}</dd></div>
        <div><dt>{t.account.mobile}</dt><dd>{data.mobile ? <><span dir="ltr">{data.mobile}</span>{v(data.mobileVerified)}</> : <span style={{ color: "var(--muted)", fontWeight: 500 }}>{t.account.none}</span>}</dd></div>
        <div><dt>{t.account.method}</dt><dd>{methodName}</dd></div>
        {data.createdAt ? <div><dt>{t.account.member}</dt><dd>{when(data.createdAt)}</dd></div> : null}
      </dl>
      <p style={{ color: "var(--muted)", fontSize: 13, margin: "12px 0 0" }}>{t.account.contact}</p>
    </section>
  );
}

// ================================================================================================= authenticator app

/**
 * Two-step verification with an authenticator app. Set it up (QR + first code, then the recovery codes once), see how many recovery codes
 * are left and make new ones with a fresh code. There is deliberately no "turn off": a lost phone goes through the sign-in screen
 * (recovery code, or the emailed code and a waiting period), or support.
 */
function TwoFactorCard({ tfState, locale, t, auth, when, reload }: { tfState: NonNullable<SecurityData["twoFactor"]>; locale: Locale; t: T; auth: Auth; when: (iso: string | null) => string; reload: () => Promise<void> }) {
  const tf = auth.twoFactor;
  const x = t.twoFactor;
  const [mode, setMode] = useState<"idle" | "setup" | "renew" | "codes">("idle");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const reason = (r: { status: number; code: number; data: { retryAfter?: number } }) => (r.code === 30101 ? tf.invalid : r.status === 429 ? tf.tooMany : tf.errorGeneric);

  const begin = async () => {
    setNote(null);
    setBusy(true);
    const r = await secCall<{ otpauthUri?: string; secret?: string; qr?: string }>("POST", "/2fa/setup", locale);
    setBusy(false);
    if (r.ok && typeof r.data.secret === "string") {
      setSetup({ otpauthUri: String(r.data.otpauthUri ?? ""), secret: r.data.secret, qr: String(r.data.qr ?? "") });
      setCode("");
      setMode("setup");
    } else setNote({ kind: "err", text: reason(r) });
  };

  const submit = async (value: string) => {
    if (busy || value.length < 6) return;
    setBusy(true);
    setBad(false);
    setNote(null);
    const r = await secCall<{ recoveryCodes?: string[] }>("POST", mode === "setup" ? "/2fa/confirm" : "/2fa/recovery", locale, { code: value });
    setBusy(false);
    if (r.ok && r.data.recoveryCodes?.length) {
      setCodes(r.data.recoveryCodes);
      setMode("codes");
      setCode("");
      return;
    }
    setBad(r.code === 30101);
    setCode("");
    setNote({ kind: "err", text: reason(r) });
  };

  const finish = async () => {
    const was = tfState.enabled;
    setMode("idle");
    setCodes([]);
    setSetup(null);
    await reload();
    setNote({ kind: "ok", text: was ? x.doneRecovery : x.doneEnabled });
  };

  return (
    <section className={s.card} id="two-factor" aria-labelledby="sec-two-factor">
      <div className={s.cardHead}>
        <h2 id="sec-two-factor"><span className={s.ic}><Icon name="shield" className="i-sm" /></span>{x.title}</h2>
        <span className={`${s.chip} ${tfState.enabled ? s.ok : s.warn}`}>{tfState.enabled ? x.on : x.off}</span>
      </div>
      <p className="lead" style={{ color: "var(--muted)", fontSize: 14, margin: "6px 0 0", maxWidth: "64ch" }}>{x.lead}</p>
      {note ? <div className={`${s.msg} ${note.kind === "ok" ? s.ok : s.err}`} role={note.kind === "ok" ? "status" : "alert"}><Icon name={note.kind === "ok" ? "check" : "alert"} className="i-sm" />{note.text}</div> : null}

      {mode === "codes" ? <RecoveryCodes bare codes={codes} tf={tf} ackLabel={x.done} onAck={() => void finish()} /> : null}

      {mode === "setup" ? (
        <div>
          <EnrolPanel setup={setup} tf={tf} t={auth} code={code} onCode={(v) => { setCode(v); setBad(false); }} onComplete={(v) => void submit(v)} invalid={bad} busy={busy} />
          <div className={s.actions} style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => void submit(code)} disabled={busy || code.length < 6}>{busy ? tf.busy : tf.enable}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setMode("idle"); setSetup(null); setCode(""); }} disabled={busy}>{x.cancel}</button>
          </div>
        </div>
      ) : null}

      {mode === "renew" ? (
        <div>
          <p style={{ fontSize: 14, margin: "14px 0 0" }}>{x.renewAsk}</p>
          <OtpInput value={code} onChange={(v) => { setCode(v); setBad(false); }} onComplete={(v) => void submit(v)} invalid={bad} t={{ verify: { title: tf.codeLabel, digit: auth.verify.digit } }} disabled={busy} />
          <div className={s.actions} style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => void submit(code)} disabled={busy || code.length < 6}>{busy ? tf.busy : x.renew}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setMode("idle"); setCode(""); }} disabled={busy}>{x.cancel}</button>
          </div>
        </div>
      ) : null}

      {mode === "idle" ? (
        tfState.enabled ? (
          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            <small style={{ color: "var(--muted)" }}>{fmt(x.since, { when: when(tfState.confirmedAt) })} · {fmt(x.left, { n: String(tfState.recoveryLeft) })}</small>
            {tfState.recoveryLeft <= 3 ? <div className={`${s.msg} ${s.warn}`}><Icon name="alert" className="i-sm" />{x.lowCodes}</div> : null}
            {tfState.resetPendingUntil ? <div className={`${s.msg} ${s.warn}`} role="status"><Icon name="info" className="i-sm" />{fmt(x.pending, { when: when(tfState.resetPendingUntil) })}</div> : null}
            <div><button type="button" className="btn btn-ghost" onClick={() => { setMode("renew"); setNote(null); }}>{x.renew}</button></div>
            <small style={{ color: "var(--muted)" }}>{x.noOff}</small>
          </div>
        ) : (
          <div style={{ marginTop: 14 }}>
            {tfState.required ? <div className={`${s.msg} ${s.warn}`}><Icon name="info" className="i-sm" />{x.requiredNote}</div> : null}
            <div className={s.actions} style={{ marginTop: 12 }}><button type="button" className="btn btn-primary" onClick={() => void begin()} disabled={busy}>{busy ? tf.busy : x.setUp}</button></div>
          </div>
        )
      ) : null}
    </section>
  );
}
