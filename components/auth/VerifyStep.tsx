"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { authPost, type AuthUser, type TwoFactorStep } from "@/lib/auth/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { Alert, OtpInput } from "./Fields";
import Turnstile from "./Turnstile";
import { commonFailure, useTurnstileGate } from "./gate";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];
const RESEND_SECONDS = 120; // the API's own cooldown between codes to one address

/**
 * Email verification: the 6-digit code, then, because verification does not start a session, a
 * sign-in with the password just typed (kept only in this component's memory, never stored). If that
 * sign-in can't happen, the visitor is sent to the sign-in page with the email verified.
 */
export default function VerifyStep({ email, password, locale, t, onSignedIn, onBack, onSignInInstead, onTwoFactor, startCooldown = true }: { email: string; password: string; locale: Locale; t: T; onSignedIn: (user: AuthUser | null) => void; onBack: () => void; /** offered once a code is refused: the address may already be verified */ onSignInInstead?: () => void; /** the account needs its second step before a session exists */ onTwoFactor?: (step: TwoFactorStep) => void; startCooldown?: boolean }) {
  const { setUser } = useAuth();
  const gate = useTurnstileGate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [misses, setMisses] = useState(0); // codes refused so far
  const [wait, setWait] = useState(0); // seconds the API asked us to hold off after a 429
  const [left, setLeft] = useState(startCooldown ? RESEND_SECONDS : 0);
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => {
    first.current?.querySelector("input")?.focus();
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  const signIn = async () => {
    const tk = gate.spend();
    const res = await authPost("/login", locale, { email, password, ...(tk ? { turnstile_token: tk } : {}) });
    if (res.ok && res.data.user) {
      setUser(res.data.user);
      onSignedIn(res.data.user);
    } else if (res.status === 428 && res.data.twoFactor && onTwoFactor) {
      onTwoFactor(res.data.twoFactor); // verified; the second step comes before any session
    } else if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void signIn());
      setError(t.errors.turnstile);
      setBusy(false);
    } else {
      onSignedIn(null); // verified, but signing in didn't work: the sign-in page takes it from here
    }
  };

  const verify = async (value = code) => {
    if (busy || wait > 0) return;
    if (value.length < 6) {
      setError(t.errors.code);
      return;
    }
    setError(null);
    setBad(false);
    setBusy(true);
    const res = await authPost("/otp/verify", locale, { email, otp: value });
    if (res.ok && res.data.verified) {
      await signIn();
      return;
    }
    setBusy(false);
    if (res.status === 404 || res.status === 422) {
      setBad(true);
      setMisses((n) => n + 1);
      setCode("");
      setError(t.errors.invalidCode);
      first.current?.querySelector("input")?.focus();
    } else {
      // not a wrong code (rate limit, outage): the boxes stay neutral, and on a 429 we hold off for as long as the API says
      if (res.status === 429 && res.data.retryAfter) setWait(Math.min(Math.ceil(res.data.retryAfter), 300));
      setError(commonFailure(res, t));
    }
  };

  const resend = async () => {
    if (left > 0 || busy) return;
    setError(null);
    setInfo(null);
    setBad(false);
    const tk = gate.spend();
    const res = await authPost("/otp/resend", locale, { email, ...(tk ? { turnstile_token: tk } : {}) });
    if (res.ok) {
      setInfo(t.verify.resent);
      setLeft(RESEND_SECONDS);
    } else if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void resend());
      setError(t.errors.turnstile);
    } else {
      setError(commonFailure(res, t));
    }
  };

  return (
    <div>
      <button type="button" className={s.backBtn} onClick={onBack}><Icon name="arrow-right" className={`i-sm ${s.flipX}`} />{t.verify.wrongEmail}</button>
      <span className={s.ic}><Icon name="mail" /></span>
      <h1>{t.verify.title}</h1>
      <p className={s.sub}>{t.verify.sub.split("{email}")[0]}<b dir="ltr">{email}</b>{t.verify.sub.split("{email}")[1]}</p>
      {error ? <Alert>{error}</Alert> : info ? <Alert kind="ok">{info}</Alert> : null}
      {misses > 0 && onSignInInstead ? (
        <p className={s.note}>{t.verify.alreadyVerified} <button type="button" className={s.link} onClick={onSignInInstead}>{t.verify.signInInstead}</button></p>
      ) : null}
      <div ref={first}>
        <OtpInput value={code} onChange={(v) => { setCode(v); setBad(false); }} onComplete={(v) => void verify(v)} invalid={bad} t={t} disabled={busy} />
      </div>
      {gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null}
      <div className={s.otpMeta}>
        <button type="button" className={s.link} onClick={() => void resend()} disabled={left > 0}>
          {left > 0 ? t.verify.resendIn.replace("{s}", String(left)) : t.verify.resend}
        </button>
        <span className={s.muted}>{t.verify.note}</span>
      </div>
      <button type="button" className={`btn btn-primary ${s.submit}`} onClick={() => void verify()} disabled={busy || wait > 0 || code.length < 6}>
        {busy ? t.verify.busy : wait > 0 ? t.verify.tryAgainIn.replace("{s}", String(wait)) : t.verify.action}
      </button>
    </div>
  );
}
