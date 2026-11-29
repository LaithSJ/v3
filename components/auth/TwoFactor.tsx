"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { authPost, type AuthResult, type AuthUser, type TwoFactorStep } from "@/lib/auth/client";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { fmt } from "@/i18n/fmt";
import { Alert, OtpInput } from "./Fields";
import Turnstile from "./Turnstile";
import { commonFailure, useTurnstileGate } from "./gate";
import s from "./Auth.module.css";

type T = Dictionary["auth"];
export type TF = T["twoFactor"];
export type Setup = { otpauthUri: string; secret: string; qr: string };

/** The explanation of a refused second-step call, in our own words (the API's text is never shown). `expired` means the sign-in must start over. */
export function failureText(res: Pick<AuthResult, "status" | "code" | "data">, t: T): { text: string; expired: boolean } {
  if (res.code === 30103) return { text: t.twoFactor.expired, expired: true };
  if (res.code === 30101 || res.status === 422) return { text: t.twoFactor.invalid, expired: false };
  return { text: commonFailure(res as AuthResult, t), expired: false };
}

/** A small button that copies text and says so for two seconds. */
function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          },
          () => {},
        );
      }}
    >
      <Icon name={copied ? "check" : "copy"} className="i-sm" />
      <span aria-live="polite">{copied ? done : label}</span>
    </button>
  );
}

/** QR code, the key typed by hand, and the box for the first code. Used when signing in and on the Security page. */
export function EnrolPanel({ setup, tf, t, code, onCode, onComplete, invalid, busy }: { setup: Setup | null; tf: TF; t: T; code: string; onCode: (v: string) => void; onComplete: (v: string) => void; invalid: boolean; busy: boolean }) {
  if (!setup) return <p className={s.sub} role="status">{tf.loading}</p>;
  return (
    <div>
      <p className={s.tfStep}>{tf.step1}</p>
      {setup.qr ? (
        <div className={s.tfQr}>
          {/* a data: URL made by our own server from the otpauth address; an <img> cannot run scripts */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt={tf.qrAlt} width={200} height={200} />
        </div>
      ) : null}
      <p className={s.note}>{tf.step1b}</p>
      <div className={s.tfKey}>
        <code>{setup.secret}</code>
        <CopyButton text={setup.secret.replace(/\s+/g, "")} label={tf.copy} done={tf.copied} />
      </div>
      <p className={s.tfStep}>{tf.step2}</p>
      <OtpInput value={code} onChange={onCode} onComplete={onComplete} invalid={invalid} t={{ verify: { title: tf.codeLabel, digit: t.verify.digit } }} disabled={busy} />
    </div>
  );
}

/** Ten recovery codes, shown once: copy, download, and a tick before moving on. */
export function RecoveryCodes({ codes, tf, onAck, ackLabel, bare }: { codes: string[]; tf: TF; onAck: () => void; ackLabel: string; /** inside a card that already has its own heading */ bare?: boolean }) {
  const [saved, setSaved] = useState(false);
  const text = useMemo(() => `${tf.fileTitle}\n${tf.fileNote}\n\n${codes.join("\n")}\n`, [codes, tf]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "egiftly-recovery-codes.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div>
      {bare ? null : <span className={`${s.ic} ${s.icOk}`}><Icon name="shield" /></span>}
      {bare ? <h3 style={{ fontSize: 16, margin: "14px 0 0" }}>{tf.recoveryTitle}</h3> : <h1>{tf.recoveryTitle}</h1>}
      <p className={s.sub}>{tf.recoverySub}</p>
      <ul className={s.tfCodes} aria-label={tf.recoveryTitle}>
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className={s.tfActions}>
        <CopyButton text={codes.join("\n")} label={tf.copyAll} done={tf.copied} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={download}><Icon name="download" className="i-sm" />{tf.download}</button>
      </div>
      <label className={s.tfCheck}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        <span>{tf.saved}</span>
      </label>
      <button type="button" className={`btn btn-primary ${s.submit}`} onClick={onAck} disabled={!saved}>{ackLabel}</button>
    </div>
  );
}

type Mode = "code" | "recovery" | "lost" | "lostPin" | "lostDone" | "codes";

/**
 * The second step of a sign-in that the API stopped before issuing a session. `required`: type the code from the authenticator app
 * (or a recovery code; or start the lost-device request). `enrol`: set the app up first (QR + first code), then save the recovery
 * codes. The one-use id the API issued is in an httpOnly cookie, so nothing here ever holds it. When the step ends, the session cookie
 * is already set; the browser only learns the user.
 */
export default function TwoFactorFlow({ kind, locale, t, onDone, onExpired, onBack }: { kind: TwoFactorStep; locale: Locale; t: T; onDone: (user?: AuthUser) => void; onExpired: () => void; onBack: () => void }) {
  const tf = t.twoFactor;
  const { setUser } = useAuth();
  const gate = useTurnstileGate();
  const [mode, setMode] = useState<Mode>("code");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [pin, setPin] = useState("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [user, setUserState] = useState<AuthUser | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetAt, setResetAt] = useState<string | null>(null);
  const started = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  // set-up: ask for the secret once when the step opens
  useEffect(() => {
    if (kind !== "enrol" || started.current) return;
    started.current = true;
    void (async () => {
      const res = await authPost("/2fa/setup", locale);
      if (res.ok && typeof res.data.secret === "string") setSetup({ otpauthUri: String(res.data.otpauthUri ?? ""), secret: res.data.secret, qr: String(res.data.qr ?? "") });
      else if (failureText(res, t).expired) onExpired();
      else setError(failureText(res, t).text);
    })();
  }, [kind, locale, t, onExpired]);
  useEffect(() => {
    box.current?.querySelector("input")?.focus();
  }, [mode, setup]);

  const fail = (res: AuthResult, redo: () => void) => {
    setBusy(false);
    if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, redo);
      setError(t.errors.turnstile);
      return;
    }
    const f = failureText(res, t);
    if (f.expired) return onExpired();
    setBad(res.code === 30101 || res.status === 422);
    setError(f.text);
    setCode("");
    setRecovery("");
    setPin("");
    box.current?.querySelector("input")?.focus();
  };

  const finish = (u: AuthUser) => {
    setUser(u);
    onDone(u);
  };

  const submit = async (value: string, via: "code" | "recovery" | "confirm") => {
    if (busy) return;
    setError(null);
    setBad(false);
    setBusy(true);
    const tk = gate.spend();
    const turn = tk ? { turnstile_token: tk } : {};
    const res =
      via === "recovery"
        ? await authPost("/2fa/verify", locale, { recoveryCode: value, ...turn })
        : await authPost(via === "confirm" ? "/2fa/confirm" : "/2fa/verify", locale, { code: value, ...turn });
    if (res.ok && res.data.user) {
      if (via === "confirm" && res.data.recoveryCodes?.length) {
        setCodes(res.data.recoveryCodes);
        setUserState(res.data.user); // signed in already (cookie set), but the codes must be seen first
        setMode("codes");
        setBusy(false);
        return;
      }
      return finish(res.data.user);
    }
    fail(res, () => void submit(value, via));
  };

  const sendLost = async () => {
    setBusy(true);
    setError(null);
    const res = await authPost("/2fa/lost", locale);
    setBusy(false);
    if (res.ok) setMode("lostPin");
    else fail(res, () => void sendLost());
  };

  const confirmLost = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setBad(false);
    const res = await authPost("/2fa/lost-confirm", locale, { pin: value });
    if (res.ok) {
      setBusy(false);
      setResetAt(typeof res.data.resetAt === "string" ? res.data.resetAt : null);
      setMode("lostDone");
    } else fail(res, () => void confirmLost(value));
  };

  const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "");
  const back = <button type="button" className={s.backBtn} onClick={onBack}><Icon name="arrow-right" className={`i-sm ${s.flipX}`} />{tf.back}</button>;
  const alert: ReactNode = error ? <Alert>{error}</Alert> : null;
  const turnstile = gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null;

  if (mode === "codes" && user) {
    return <RecoveryCodes codes={codes} tf={tf} ackLabel={tf.continue} onAck={() => finish(user)} />;
  }

  if (kind === "enrol") {
    return (
      <div ref={box}>
        {back}
        <span className={s.ic}><Icon name="shield" /></span>
        <h1>{tf.enrolTitle}</h1>
        <p className={s.sub}>{tf.enrolSub}</p>
        {alert}
        <EnrolPanel setup={setup} tf={tf} t={t} code={code} onCode={(v) => { setCode(v); setBad(false); }} onComplete={(v) => void submit(v, "confirm")} invalid={bad} busy={busy} />
        {turnstile}
        <button type="button" className={`btn btn-primary ${s.submit}`} onClick={() => void submit(code, "confirm")} disabled={busy || code.length < 6 || !setup}>{busy ? tf.busy : tf.enable}</button>
      </div>
    );
  }

  if (mode === "lost" || mode === "lostPin" || mode === "lostDone") {
    return (
      <div ref={box}>
        <button type="button" className={s.backBtn} onClick={() => { setMode("code"); setError(null); }}><Icon name="arrow-right" className={`i-sm ${s.flipX}`} />{tf.useApp}</button>
        <span className={s.ic}><Icon name="mail" /></span>
        <h1>{tf.lostTitle}</h1>
        {mode === "lost" ? (
          <>
            <p className={s.sub}>{fmt(tf.lostBody, { h: "24" })}</p>
            {alert}
            <button type="button" className={`btn btn-primary ${s.submit}`} onClick={() => void sendLost()} disabled={busy}>{busy ? tf.busy : tf.lostSend}</button>
          </>
        ) : mode === "lostPin" ? (
          <>
            <p className={s.sub}>{tf.lostSent}</p>
            {alert}
            <OtpInput value={pin} onChange={(v) => { setPin(v); setBad(false); }} onComplete={(v) => void confirmLost(v)} invalid={bad} t={{ verify: { title: tf.lostPinLabel, digit: t.verify.digit } }} disabled={busy} />
            {turnstile}
            <button type="button" className={`btn btn-primary ${s.submit}`} onClick={() => void confirmLost(pin)} disabled={busy || pin.length < 6}>{busy ? tf.busy : tf.lostConfirm}</button>
          </>
        ) : (
          <Alert kind="ok">{fmt(tf.lostDone, { when: when(resetAt) })}</Alert>
        )}
      </div>
    );
  }

  return (
    <div ref={box}>
      {back}
      <span className={s.ic}><Icon name="shield" /></span>
      <h1>{tf.title}</h1>
      <p className={s.sub}>{mode === "recovery" ? tf.recoverySignInSub : tf.sub}</p>
      {alert}
      {mode === "code" ? (
        <OtpInput value={code} onChange={(v) => { setCode(v); setBad(false); }} onComplete={(v) => void submit(v, "code")} invalid={bad} t={{ verify: { title: tf.codeLabel, digit: t.verify.digit } }} disabled={busy} />
      ) : (
        <form className={s.tfRecovery} onSubmit={(e) => { e.preventDefault(); void submit(recovery, "recovery"); }}>
          <input aria-label={tf.recoveryLabel} aria-invalid={bad || undefined} value={recovery} onChange={(e) => { setRecovery(e.target.value); setBad(false); }} placeholder="xxxxx-xxxxx" maxLength={20} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={busy} />
        </form>
      )}
      {turnstile}
      <button type="button" className={`btn btn-primary ${s.submit}`} onClick={() => void submit(mode === "code" ? code : recovery, mode === "code" ? "code" : "recovery")} disabled={busy || (mode === "code" ? code.length < 6 : recovery.trim().length < 8)}>
        {busy ? tf.busy : tf.action}
      </button>
      <div className={s.tfLinks}>
        <button type="button" className={s.link} onClick={() => { setMode(mode === "code" ? "recovery" : "code"); setError(null); setBad(false); }}>{mode === "code" ? tf.useRecovery : tf.useApp}</button>
        <button type="button" className={s.link} onClick={() => { setMode("lost"); setError(null); }}>{tf.lostLink}</button>
      </div>
    </div>
  );
}
