"use client";

import { useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { authPost, EMAIL_RE } from "@/lib/auth/client";
import { Alert, Field, OtpInput, PasswordField, TextInput, ViewLink } from "./Fields";
import Turnstile from "./Turnstile";
import { commonFailure, useTurnstileGate } from "./gate";
import type { AuthView } from "./context";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];
type Step = "email" | "code" | "password" | "done";

/**
 * Password reset in three screens: email, then the emailed code (plus a second emailed code when
 * the API requires it: `extraSecret`), then the new password. The answer to "send code" is the same
 * whether or not the email has an account.
 */
export default function ForgotFlow({ locale, t, extraSecret, email, onEmail, go }: { locale: Locale; t: T; extraSecret: boolean; email: string; onEmail: (v: string) => void; go: (v: AuthView) => void }) {
  const gate = useTurnstileGate();
  const { refresh } = useAuth();
  const [step, setStep] = useState<Step>("email");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [password, setPassword] = useState("");
  const [rejected, setRejected] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const mail = email.trim();
    if (!EMAIL_RE.test(mail)) return setFieldError({ email: t.errors.email });
    setFieldError({});
    setError(null);
    setBusy(true);
    const tk = gate.spend();
    const res = await authPost("/password/forgot", locale, { email: mail, ...(tk ? { turnstile_token: tk } : {}) });
    setBusy(false);
    if (res.ok) return setStep("code");
    if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void sendCode());
      return setError(t.errors.turnstile);
    }
    setError(commonFailure(res, t));
  };

  const checkCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (code.length < 6 || (extraSecret && !secret.trim())) return setError(t.errors.code);
    setError(null);
    setBad(false);
    setBusy(true);
    const res = await authPost("/password/verify", locale, { email: email.trim(), token: code, ...(extraSecret ? { secret: secret.trim() } : {}) });
    setBusy(false);
    if (res.ok) return setStep("password");
    if (res.status === 422) {
      setBad(true);
      return setError(t.errors.invalidCode);
    }
    setError(commonFailure(res, t));
  };

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!password) return setFieldError({ password: t.errors.password });
    setFieldError({});
    setError(null);
    setBusy(true);
    const res = await authPost("/password/reset", locale, { email: email.trim(), token: code, password, ...(extraSecret ? { secret: secret.trim() } : {}) });
    setBusy(false);
    if (res.ok) {
      void refresh(); // the reset signed this browser out too (the server dropped the cookie): the header must say so
      return setStep("done");
    }
    if (res.code === 20010 && res.data.rules?.length) {
      const weak = t.errors.weak as Record<string, string>;
      setRejected(password);
      return setFieldError({ password: res.data.rules.map((r) => weak[r]).filter(Boolean).join(" ") || t.errors.generic });
    }
    if (res.status === 422) {
      // the code was used up or expired between the two screens
      setStep("code");
      setCode("");
      return setError(t.errors.invalidCode);
    }
    setError(commonFailure(res, t));
  };

  if (step === "done") {
    return (
      <div className={s.welcome}>
        <span className={`${s.ic} ${s.icOk}`}><Icon name="check" /></span>
        <h1>{t.reset.doneTitle}</h1>
        <p className={s.sub}>{t.reset.doneSub}</p>
        <ViewLink view="login" locale={locale} go={go} className={`btn btn-primary ${s.submit}`}>{t.signIn}</ViewLink>
      </div>
    );
  }

  if (step === "password") {
    return (
      <div>
        <span className={s.ic}><Icon name="lock" /></span>
        <h1>{t.reset.newTitle}</h1>
        <p className={s.sub}>{t.reset.newSub}</p>
        {error ? <Alert>{error}</Alert> : null}
        <div className={s.notice} role="note"><Icon name="info" className="i-sm" /><div><b>{t.reset.signOutTitle}</b><br />{t.reset.signOutNotice}</div></div>
        <form onSubmit={save} noValidate>
          <PasswordField id="reset-password" label={t.passwordNew} value={password} onChange={(v) => { setPassword(v); setFieldError((f) => ({ ...f, password: undefined })); }} t={t} error={fieldError.password} autoComplete="new-password" placeholder={t.passwordCreatePlaceholder} meter rejected={rejected} />
          <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={busy}>{busy ? t.reset.saving : t.reset.save}</button>
        </form>
      </div>
    );
  }

  if (step === "code") {
    return (
      <div>
        <button type="button" className={s.backBtn} onClick={() => { setStep("email"); setError(null); }}><Icon name="arrow-right" className={`i-sm ${s.flipX}`} />{t.verify.wrongEmail}</button>
        <span className={s.ic}><Icon name="mail" /></span>
        <h1>{t.reset.sentTitle}</h1>
        <p className={s.sub}>{t.reset.sentSub.split("{email}")[0]}<b dir="ltr">{email.trim()}</b>{t.reset.sentSub.split("{email}")[1]}</p>
        {error ? <Alert>{error}</Alert> : null}
        <form onSubmit={checkCode} noValidate>
          <OtpInput value={code} onChange={(v) => { setCode(v); setBad(false); }} invalid={bad} t={t} disabled={busy} />
          {extraSecret ? (
            <Field label={t.reset.secret} htmlFor="reset-secret" hint={t.reset.secretHint}>
              <TextInput id="reset-secret" name="secret" type="text" autoComplete="off" autoCapitalize="characters" value={secret} onChange={(e) => setSecret(e.target.value)} maxLength={40} />
            </Field>
          ) : null}
          <p className={s.note}>{t.reset.note}</p>
          <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={busy || code.length < 6}>{busy ? t.verify.busy : t.reset.next}</button>
        </form>
      </div>
    );
  }

  return (
    <div>
      <h1>{t.forgot.title}</h1>
      <p className={s.sub}>{t.forgot.sub}</p>
      {error ? <Alert>{error}</Alert> : null}
      <form onSubmit={sendCode} noValidate>
        <Field label={t.email} htmlFor="forgot-email" error={fieldError.email}>
          <TextInput id="forgot-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder={t.emailPlaceholder} value={email} onChange={(e) => { onEmail(e.target.value); setFieldError((f) => ({ ...f, email: undefined })); }} invalid={!!fieldError.email} maxLength={254} autoFocus />
        </Field>
        {gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null}
        <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={busy}>{busy ? t.reset.sending : t.reset.send}</button>
      </form>
      <p className={s.alt}><ViewLink view="login" locale={locale} go={go}>{t.backToLogin}</ViewLink></p>
    </div>
  );
}
