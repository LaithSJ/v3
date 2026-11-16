"use client";

import { useState } from "react";
import ForgotFlow from "./ForgotFlow";
import LoginForm from "./LoginForm";
import RegisterFlow from "./RegisterFlow";
import s from "./Auth.module.css";
import { useAuthUi, type AuthView } from "./context";

/**
 * The three account screens with one shared email, so switching between them (in the dialog or on the
 * standalone pages) keeps what was typed. The parent owns `view` because it also decides the brand
 * panel, the dialog's label and, on the pages, the address bar. Each screen unmounts on a switch, so
 * its password and half-filled state are dropped.
 */
export default function AuthFlow({ view, go, next, onDone, onGuard }: { view: AuthView; go: (v: AuthView) => void; /** locale path to carry into the links between screens */ next?: string; onDone: () => void; onGuard?: (active: boolean) => void }) {
  const { locale, t, extraSecret } = useAuthUi();
  const [email, setEmail] = useState("");
  const screen =
    view === "register" ? (
      <RegisterFlow locale={locale} t={t} email={email} onEmail={setEmail} next={next} go={go} onDone={onDone} onGuard={onGuard} />
    ) : view === "forgot" ? (
      <ForgotFlow locale={locale} t={t} extraSecret={extraSecret} email={email} onEmail={setEmail} go={go} />
    ) : (
      <LoginForm locale={locale} t={t} email={email} onEmail={setEmail} next={next} go={go} onDone={onDone} onGuard={onGuard} />
    );
  return <div key={view} className={s.view}>{screen}</div>;
}
