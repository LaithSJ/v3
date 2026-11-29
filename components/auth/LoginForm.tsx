"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authPost, EMAIL_RE, type TwoFactorStep } from "@/lib/auth/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { login } from "@/lib/analytics/gtag";
import { Alert, Field, PasswordField, TextInput, ViewLink } from "./Fields";
import SocialButtons, { useSocialSignIn } from "./Social";
import Turnstile from "./Turnstile";
import TwoFactorFlow from "./TwoFactor";
import VerifyStep from "./VerifyStep";
import { commonFailure, useTurnstileGate } from "./gate";
import type { AuthView } from "./context";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];

/** Sign in. `email` lives in the parent so it survives a switch to another screen; `next` is only used to build the links. */
export default function LoginForm({ locale, t, email, onEmail, next, go, onDone, onGuard }: { locale: Locale; t: T; email: string; onEmail: (v: string) => void; next?: string; go: (v: AuthView) => void; onDone: () => void; onGuard?: (active: boolean) => void }) {
  const { setUser } = useAuth();
  const gate = useTurnstileGate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [twoFactor, setTwoFactor] = useState<TwoFactorStep | null>(null);
  const social = useSocialSignIn({ locale, t, gate, onError: setError, onDone, onTwoFactor: setTwoFactor });
  useEffect(() => {
    onGuard?.(verifying);
    return () => onGuard?.(false);
  }, [verifying, onGuard]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const mail = email.trim();
    const problems = { email: !EMAIL_RE.test(mail) ? t.errors.email : undefined, password: !password ? t.errors.password : undefined };
    setFieldError(problems);
    if (problems.email || problems.password) return;
    setError(null);
    setUnverified(false);
    setBusy(true);
    const tk = gate.spend();
    const res = await authPost("/login", locale, { email: mail, password, ...(tk ? { turnstile_token: tk } : {}) });
    if (res.ok && res.data.user) {
      setUser(res.data.user);
      login("password");
      onDone();
      return;
    }
    setBusy(false);
    if (res.status === 428 && res.data.twoFactor) setTwoFactor(res.data.twoFactor);
    else if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void submit());
      setError(t.errors.turnstile);
    } else if (res.status === 401) setError(t.errors.credentials);
    else if (res.status === 430) setUnverified(true);
    else setError(commonFailure(res, t));
  };

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    const tk = gate.spend();
    const res = await authPost("/otp/resend", locale, { email: email.trim(), ...(tk ? { turnstile_token: tk } : {}) });
    setBusy(false);
    if (res.ok) setVerifying(true);
    else if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void sendCode());
      setError(t.errors.turnstile);
    } else setError(commonFailure(res, t));
  };

  if (twoFactor) {
    return (
      <TwoFactorFlow
        kind={twoFactor}
        locale={locale}
        t={t}
        onDone={() => { login("2fa"); onDone(); }}
        onBack={() => { setTwoFactor(null); setPassword(""); }}
        onExpired={() => { setTwoFactor(null); setPassword(""); setError(t.twoFactor.expired); }}
      />
    );
  }

  if (verifying) {
    return (
      <VerifyStep
        email={email.trim()}
        password={password}
        locale={locale}
        t={t}
        startCooldown
        onBack={() => setVerifying(false)}
        onTwoFactor={(step) => { setVerifying(false); setTwoFactor(step); }}
        onSignedIn={(user) => (user ? (login("password"), onDone()) : (setVerifying(false), setUnverified(false), setError(t.errors.afterVerify)))}
      />
    );
  }

  return (
    <div>
      <h1>{t.login.title}</h1>
      <p className={s.sub}>{t.login.sub}</p>
      {error ? <Alert>{error}</Alert> : null}
      {unverified ? (
        <Alert kind="info">
          {t.errors.unverified}{" "}
          <button type="button" className={s.link} onClick={() => void sendCode()} disabled={busy}>{t.errors.sendCode}</button>
        </Alert>
      ) : null}
      <SocialButtons mode="login" social={social} t={t} disabled={busy} />
      <form onSubmit={submit} noValidate>
        <Field label={t.email} htmlFor="login-email" error={fieldError.email}>
          <TextInput id="login-email" name="email" type="email" inputMode="email" autoComplete="username" placeholder={t.emailPlaceholder} value={email} onChange={(e) => { onEmail(e.target.value); setFieldError((f) => ({ ...f, email: undefined })); }} invalid={!!fieldError.email} maxLength={254} autoFocus />
        </Field>
        <PasswordField
          id="login-password"
          label={t.password}
          value={password}
          onChange={(v) => { setPassword(v); setFieldError((f) => ({ ...f, password: undefined })); }}
          t={t}
          error={fieldError.password}
          autoComplete="current-password"
          placeholder={t.passwordPlaceholder}
          aside={<ViewLink view="forgot" locale={locale} go={go} className={`${s.link} ${s.linkSm}`}>{t.forgotLink}</ViewLink>}
        />
        {gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null}
        <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={busy}>{busy ? t.signingIn : t.signIn}</button>
      </form>
      <p className={s.alt}>{t.noAccount} <ViewLink view="register" locale={locale} next={next} go={go}>{t.createAccount}</ViewLink></p>
    </div>
  );
}
