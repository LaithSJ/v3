"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/providers/AuthProvider";
import { login } from "@/lib/analytics/gtag";
import { authPost, deviceSignals, type AuthResult, type TwoFactorStep } from "@/lib/auth/client";
import { GOOGLE_CLIENT_ID, googleCode, preloadGoogle } from "@/lib/auth/google";
import { isPasskeySupported, passkeySignIn } from "@/lib/auth/passkey";
import { commonFailure, type useTurnstileGate } from "./gate";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];
type Kind = "google" | "passkey";

/**
 * Sign in with Google or a passkey. Both end like a password sign-in (the server sets the session
 * cookie, the browser only learns the user), and both reuse the form's Turnstile gate: when the API
 * asks for the check, the widget appears and the visitor presses the button again (the popup and
 * the WebAuthn prompt need a fresh click, and Google's one-time code is already spent by then).
 */
export function useSocialSignIn({ locale, t, gate, onError, onDone, onTwoFactor }: { locale: Locale; t: T; gate: ReturnType<typeof useTurnstileGate>; onError: (message: string | null) => void; onDone: () => void; onTwoFactor?: (step: TwoFactorStep) => void }) {
  const { setUser } = useAuth();
  const [busy, setBusy] = useState<Kind | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability, known only after hydration
    setPasskeySupported(isPasskeySupported());
    preloadGoogle(); // the popup must open inside the click, so the script has to be there already
  }, []);

  const settle = (res: AuthResult, kind: Kind) => {
    if (res.ok && res.data.user) {
      setUser(res.data.user);
      login(kind); // "google" | "passkey" (a Google account created here counts as a login: the API does not say which it was)
      onDone();
      return;
    }
    setBusy(null);
    if (res.status === 428 && res.data.twoFactor && onTwoFactor) {
      onTwoFactor(res.data.twoFactor); // Google proved the person; the authenticator step is still needed
    } else if (res.status === 428 && res.data.site_key) {
      gate.require(res.data.site_key, () => {});
      onError(t.social.checkThenRetry);
    } else if (res.status === 429 || res.status === 0) onError(commonFailure(res, t));
    else if (res.code === 20005) onError(t.errors.blocked);
    else if (kind === "passkey" && res.code === 30011) onError(t.social.passkeyExpired);
    else onError(kind === "google" ? t.social.googleFailed : t.social.passkeyFailed);
  };

  const google = async () => {
    if (busy) return;
    onError(null);
    setBusy("google");
    const g = await googleCode();
    if ("cancelled" in g) return setBusy(null);
    if ("failed" in g) {
      setBusy(null);
      return onError(t.social.googleFailed);
    }
    const tk = gate.spend();
    // same device context as email registration: without it Google sign-ups would skip the risk engine's device rules
    const device = await deviceSignals();
    settle(await authPost("/google", locale, { code: g.code, ...(tk ? { turnstile_token: tk } : {}), ...device }), "google");
  };

  const passkey = async () => {
    if (busy) return;
    onError(null);
    setBusy("passkey");
    const out = await passkeySignIn(locale, gate.spend() || undefined);
    if ("cancelled" in out) return setBusy(null);
    if ("unsupported" in out) {
      setBusy(null);
      return onError(t.social.passkeyFailed);
    }
    settle(out.result, "passkey");
  };

  return { busy, google, passkey, passkeySupported };
}

/** The buttons plus the "or" divider; renders nothing when neither method is available here. */
export default function SocialButtons({ mode, social, t, disabled }: { mode: "login" | "register"; social: ReturnType<typeof useSocialSignIn>; t: T; disabled?: boolean }) {
  const showPasskey = mode === "login" && social.passkeySupported;
  const showGoogle = !!GOOGLE_CLIENT_ID;
  if (!showPasskey && !showGoogle) return null;
  const off = disabled || social.busy !== null;
  return (
    <div className={s.social}>
      {showPasskey ? (
        <>
          <button type="button" className={`btn btn-dark ${s.sbtn}`} onClick={() => void social.passkey()} disabled={off} aria-busy={social.busy === "passkey"}>
            <Icon name="key" className="i-sm" />{social.busy === "passkey" ? t.social.passkeyBusy : t.social.passkey}
          </button>
          <small className={s.hint}>{t.social.passkeyHint}</small>
        </>
      ) : null}
      {showGoogle ? (
        <button type="button" className={`btn btn-ghost ${s.sbtn}`} onClick={() => void social.google()} disabled={off} aria-busy={social.busy === "google"}>
          <Icon name="user" className="i-sm" />{social.busy === "google" ? t.social.googleBusy : t.social.google}
        </button>
      ) : null}
      <div className={s.or}><span>{mode === "login" ? t.social.or : t.social.orSignUp}</span></div>
    </div>
  );
}
