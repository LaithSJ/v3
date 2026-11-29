"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import { authPost, deviceSignals, EMAIL_RE, recaptchaToken, type TwoFactorStep } from "@/lib/auth/client";
import { routes } from "@/lib/routes";
import { Alert, Field, PasswordField, TextInput, ViewLink } from "./Fields";
import SocialButtons, { useSocialSignIn } from "./Social";
import Turnstile from "./Turnstile";
import { signUp } from "@/lib/analytics/gtag";
import TwoFactorFlow from "./TwoFactor";
import VerifyStep from "./VerifyStep";
import { commonFailure, useTurnstileGate } from "./gate";
import type { AuthView } from "./context";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];
type Step = "details" | "verify" | "twofactor" | "done";

function Steps({ current, labels }: { current: number; labels: string[] }) {
  return (
    <ol className={s.steps} aria-label="Progress">
      {labels.map((label, i) => (
        <li key={label} className={i + 1 < current ? s.stepDone : i + 1 === current ? s.stepCur : ""} aria-current={i + 1 === current ? "step" : undefined}>
          <span>{i + 1 < current ? <Icon name="check" /> : i + 1}</span>{label}
        </li>
      ))}
    </ol>
  );
}

/** Create an account. `onGuard(true)` while the visitor is on the code screen: leaving then strands an unverified account. */
export default function RegisterFlow({ locale, t, email, onEmail, next, go, onDone, onGuard }: { locale: Locale; t: T; email: string; onEmail: (v: string) => void; next?: string; go: (v: AuthView) => void; onDone: () => void; onGuard?: (active: boolean) => void }) {
  const gate = useTurnstileGate();
  const [step, setStep] = useState<Step>("details");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [rejected, setRejected] = useState<string | undefined>();
  const [website, setWebsite] = useState(""); // decoy field
  const [error, setError] = useState<string | null>(null);
  const [exists, setExists] = useState(false);
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string; terms?: string }>({});
  const [busy, setBusy] = useState(false);
  const [tfKind, setTfKind] = useState<TwoFactorStep>("enrol");
  const toTwoFactor = (k: TwoFactorStep) => {
    setTfKind(k);
    setStep("twofactor");
  };
  const social = useSocialSignIn({ locale, t, gate, onError: setError, onDone, onTwoFactor: toTwoFactor });
  const redirect = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (redirect.current) clearTimeout(redirect.current); }, []);
  useEffect(() => {
    onGuard?.(step === "verify");
    return () => onGuard?.(false);
  }, [step, onGuard]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const mail = email.trim();
    const problems = {
      email: !EMAIL_RE.test(mail) ? t.errors.email : undefined,
      password: !password ? t.errors.password : undefined,
      terms: !terms ? t.errors.terms : undefined,
    };
    setFieldError(problems);
    if (problems.email || problems.password || problems.terms) return;
    setError(null);
    setExists(false);
    setBusy(true);

    const tk = gate.spend();
    // both are context for the server's fraud checks; neither may ever stop a registration by failing
    const [recaptcha, device] = await Promise.all([recaptchaToken("register"), deviceSignals()]);
    const res = await authPost("/register", locale, {
      email: mail,
      password,
      ...(recaptcha ? { recaptcha_token: recaptcha } : {}),
      ...(tk ? { turnstile_token: tk } : {}),
      ...device,
      website,
    });
    setBusy(false);

    if (res.ok) return setStep("verify");
    if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => void submit());
      return setError(t.errors.turnstile);
    }
    if (res.code === 20010 && res.data.rules?.length) {
      const weak = t.errors.weak as Record<string, string>;
      setRejected(password);
      return setFieldError({ password: res.data.rules.map((r) => weak[r]).filter(Boolean).join(" ") || t.errors.generic });
    }
    if (res.code === 20003) return setExists(true);
    if ([20001, 20002, 20004].includes(res.code)) return setFieldError({ email: t.errors.email });
    if (res.code === 20005) return setError(t.errors.blocked);
    if (res.code === 20000 && res.status === 422) return setError(t.errors.verification);
    setError(commonFailure(res, t));
  };

  if (step === "verify") {
    return (
      <div>
        <Steps current={2} labels={t.steps} />
        <VerifyStep
          email={email.trim()}
          password={password}
          locale={locale}
          t={t}
          onBack={() => setStep("details")}
          onSignInInstead={() => go("login")}
          onTwoFactor={toTwoFactor}
          onSignedIn={(user) => {
            if (!user) return go("login"); // verified, but the automatic sign-in failed: the sign-in screen takes it from here
            signUp("email");
            setStep("done");
            redirect.current = setTimeout(onDone, 1800);
          }}
        />
      </div>
    );
  }

  if (step === "twofactor") {
    // verified (or signed in with Google); the authenticator step comes before the first session
    return (
      <div>
        <Steps current={3} labels={t.steps} />
        <TwoFactorFlow
          kind={tfKind}
          locale={locale}
          t={t}
          onDone={() => {
            signUp("email");
            setStep("done");
            redirect.current = setTimeout(onDone, 1800);
          }}
          onBack={() => go("login")}
          onExpired={() => go("login")}
        />
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className={s.welcome}>
        <Steps current={4} labels={t.steps} />
        <span className={`${s.ic} ${s.icOk}`}><Icon name="check" /></span>
        <h1>{t.done.title}</h1>
        <p className={s.sub}>{t.done.sub}</p>
        <button type="button" className={`btn btn-primary ${s.submit}`} onClick={onDone}>{t.done.continue}</button>
      </div>
    );
  }

  return (
    <div>
      <Steps current={1} labels={t.steps} />
      <h1>{t.register.title}</h1>
      <p className={s.sub}>{t.register.sub}</p>
      {error ? <Alert>{error}</Alert> : null}
      <SocialButtons mode="register" social={social} t={t} disabled={busy} />
      <form onSubmit={submit} noValidate>
        <Field label={t.email} htmlFor="reg-email" hint={t.emailHint} error={exists ? <>{t.errors.exists} <ViewLink view="login" locale={locale} next={next} go={go} className={s.link}>{t.errors.existsLink}</ViewLink></> : fieldError.email}>
          <TextInput id="reg-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder={t.emailPlaceholder} value={email} onChange={(e) => { onEmail(e.target.value); setExists(false); setFieldError((f) => ({ ...f, email: undefined })); }} invalid={!!fieldError.email || exists} maxLength={254} autoFocus />
        </Field>
        <PasswordField id="reg-password" label={t.passwordCreate} value={password} onChange={(v) => { setPassword(v); setFieldError((f) => ({ ...f, password: undefined })); }} t={t} error={fieldError.password} autoComplete="new-password" placeholder={t.passwordCreatePlaceholder} meter rejected={rejected} />
        <input className={s.hp} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <label className={`${s.check} ${fieldError.terms ? s.checkBad : ""}`}>
          <input type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); setFieldError((f) => ({ ...f, terms: undefined })); }} aria-invalid={fieldError.terms ? true : undefined} />
          <span className={s.box}><Icon name="check" /></span>
          <span>{t.termsBefore}<Link href={routes.site(locale, "terms")} target="_blank">{t.termsLink}</Link>{t.termsAnd}<Link href={routes.site(locale, "privacy")} target="_blank">{t.privacyLink}</Link>{t.termsAfter}</span>
        </label>
        {fieldError.terms ? <small className={s.err}><Icon name="alert" className="i-sm" />{fieldError.terms}</small> : null}
        {gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null}
        <button type="submit" className={`btn btn-primary ${s.submit}`} disabled={busy}>{busy ? t.creating : t.createAccount}</button>
      </form>
      <p className={s.alt}>{t.haveAccount} <ViewLink view="login" locale={locale} next={next} go={go}>{t.signIn}</ViewLink></p>
    </div>
  );
}
