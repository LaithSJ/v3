"use client";

import { useId, useState, useTransition } from "react";
import Icon from "@/components/ui/Icon";
import { useSite } from "@/components/providers/SiteProvider";
import { subscribe } from "@/app/[locale]/actions";
import { fmt } from "@/i18n/fmt";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Home.module.css";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Newsletter({ t }: { t: Dictionary["newsletter"] }) {
  const { locale } = useSite();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hintId = useId();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!EMAIL.test(v)) return setError(v ? t.invalid : t.empty);
    start(async () => {
      const res = await subscribe(v, locale);
      if (res.ok) setDone(v);
      else setError(res.reason === "invalid" ? t.invalid : t.error);
    });
  };

  return (
    <section className="section container" aria-labelledby="nl-title">
      <div className={s.news}>
        <div>
          <span className={s.newsIc}><Icon name="mail" /></span>
          <h2 id="nl-title">{t.title}</h2>
          <p>{t.body}</p>
        </div>
        <div>
          {done ? (
            <div className={s.nlSuccess} role="status">
              <span className="check-bubble"><Icon name="check" /></span>
              <div><b>{t.doneTitle}</b><span>{fmt(t.doneBody, { email: done })}</span></div>
            </div>
          ) : (
            <>
              <form className={`${s.nlForm} ${error ? s.nlErr : ""}`} onSubmit={submit} noValidate>
                <label className={s.nlField}>
                  <Icon name="mail" />
                  <span className="sr-only">{t.label}</span>
                  <input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder={t.placeholder}
                    value={email}
                    aria-invalid={!!error}
                    aria-describedby={hintId}
                    onChange={(e) => { setEmail(e.target.value); setError(null); }}
                  />
                </label>
                <button className="btn btn-dark" type="submit" disabled={pending}>{t.button}</button>
              </form>
              <div id={hintId} className={`${s.nlHint} ${error ? s.nlHintErr : ""}`} aria-live="polite">
                <Icon name={error ? "info" : "lock"} /><span>{error ?? t.hint}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
