"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { safeNext } from "@/lib/auth/next";
import { routes } from "@/lib/routes";
import AuthFlow from "./AuthFlow";
import { useAuthUi, type AuthView } from "./context";
import s from "./Auth.module.css";

/**
 * /login, /register and /forgot-password as full pages (deep links, emails, protected pages that
 * redirect with ?next=): the same screens as the dialog beside the brand panel. Switching screens
 * rewrites the address bar in place so the typed email survives; after success it goes to `?next=`.
 */
export default function AuthPage({ initialView }: { initialView: AuthView }) {
  const { locale, t } = useAuthUi();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"), locale);
  const link = next === `/${locale}` ? undefined : next;
  const [view, setView] = useState<AuthView>(initialView);

  // Already signed in (opened from an old link, or the back button): there is nothing to do here, so carry on to where they were going.
  const { user } = useAuth();
  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  const go = useCallback(
    (v: AuthView) => {
      setView(v);
      const url = v === "login" ? routes.login(locale, link) : v === "register" ? routes.register(locale, link) : routes.forgotPassword(locale);
      window.history.replaceState(null, "", url);
    },
    [locale, link],
  );

  return (
    <div className={s.focus} data-clarity-mask="True">
      <div className={s.focusCard}>
        <div className={s.box}>
          <AuthFlow view={view} go={go} next={link} onDone={() => router.replace(next)} />
        </div>
      </div>
    </div>
  );
}
