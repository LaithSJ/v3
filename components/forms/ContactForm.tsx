"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import { Alert, Field, TextInput } from "@/components/auth/Fields";
import Turnstile from "@/components/auth/Turnstile";
import { commonFailure, useTurnstileGate } from "@/components/auth/gate";
import auth from "@/components/auth/Auth.module.css";
import { EMAIL_RE, type AuthResult } from "@/lib/auth/client";
import { FORM_FIELDS, MAX, type FormField } from "@/lib/forms/schemas";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { fmt } from "@/i18n/fmt";
import f from "./Forms.module.css";

export type FormKind = "contact" | "bulk" | "documentation";
type Labels = { emailLabel: string; subjectPlaceholder: string; messageLabel: string; messagePlaceholder: string };
type Errors = Partial<Record<FormField, string>>;

/** POST to our own /api/{contact,bulk,documentation} (same origin). Same result shape as the auth calls, so the shared failure texts apply. */
async function formPost(kind: FormKind, locale: Locale, body: Record<string, unknown>): Promise<AuthResult> {
  try {
    const res = await fetch(`/api/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale, ...body }),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as Partial<AuthResult>;
    return { status: res.status, ok: res.ok && json.ok === true, code: json.code ?? 0, message: null, data: json.data ?? {} };
  } catch {
    return { status: 0, ok: false, code: 0, message: null, data: {} };
  }
}

// the same character rules as the schema the server applies (line breaks and tabs stay allowed in a message)
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const CONTROL_OR_BREAK = /[\u0000-\u001F\u007F]/;

/**
 * One form for the contact, bulk-order and API pages (the current site uses the same four fields on all three).
 * Fields are checked here for a quick, readable answer; the server checks them again. A hidden decoy field catches
 * bots, and Turnstile appears only when the API asks for it (428), after which the refused send repeats itself.
 */
export default function ContactForm({ kind, locale, t, labels, auth: a }: { kind: FormKind; locale: Locale; t: Dictionary["forms"]["form"]; labels: Labels; auth: Dictionary["auth"] }) {
  const gate = useTurnstileGate();
  const uid = useId();
  const [values, setValues] = useState({ name: "", email: "", subject: "", message: "" });
  const [decoy, setDecoy] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const id = (field: FormField) => `${uid}-${field}`;

  useEffect(() => {
    if (sent) sentHeading.current?.focus();
  }, [sent]);

  const set = (field: FormField) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const check = (): Errors => {
    const out: Errors = {};
    const v = { name: values.name.trim(), email: values.email.trim(), subject: values.subject.trim(), message: values.message.trim() };
    if (!v.name) out.name = t.errors.name;
    else if (v.name.length > MAX.name) out.name = fmt(t.errors.tooLong, { max: MAX.name });
    else if (CONTROL.test(v.name)) out.name = t.errors.badChars;
    if (!EMAIL_RE.test(v.email) || v.email.length > MAX.email) out.email = t.errors.email;
    if (!v.subject) out.subject = t.errors.subject;
    else if (v.subject.length > MAX.subject) out.subject = fmt(t.errors.tooLong, { max: MAX.subject });
    else if (CONTROL_OR_BREAK.test(v.subject)) out.subject = t.errors.badChars;
    if (!v.message) out.message = t.errors.message;
    else if (v.message.length > MAX.message) out.message = fmt(t.errors.tooLong, { max: MAX.message });
    else if (CONTROL.test(v.message)) out.message = t.errors.badChars;
    return out;
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const found = check();
    setErrors(found);
    const first = FORM_FIELDS.find((k) => found[k]);
    if (first) {
      setAlert(t.errors.fix);
      document.getElementById(id(first))?.focus();
      return;
    }
    setAlert(null);
    setBusy(true);
    const token = gate.spend();
    const res = await formPost(kind, locale, {
      name: values.name.trim(),
      email: values.email.trim(),
      subject: values.subject.trim(),
      message: values.message.trim(),
      website: decoy,
      ...(token ? { turnstile_token: token } : {}),
    });
    setBusy(false);
    if (res.ok) {
      setSent(true);
      return;
    }
    if (res.status === 428 && typeof res.data.site_key === "string") {
      gate.require(res.data.site_key, () => void latest.current());
      return setAlert(a.errors.turnstile);
    }
    if (res.status === 422) {
      const named = (Array.isArray(res.data.fields) ? res.data.fields : []).filter((x): x is FormField => FORM_FIELDS.includes(x as FormField));
      const next: Errors = {};
      for (const k of named) next[k] = k === "email" ? t.errors.email : t.errors[k];
      setErrors(next);
      setAlert(t.errors.fix);
      const target = FORM_FIELDS.find((k) => next[k]);
      if (target) document.getElementById(id(target))?.focus();
      return;
    }
    setAlert(commonFailure(res, a));
  };
  // a refused send is repeated from the Turnstile callback: always run the newest closure
  const latest = useRef(submit);
  useEffect(() => {
    latest.current = submit;
  });

  if (sent) {
    return (
      <div className={f.sent} role="status">
        <span className={f.sentIc}><Icon name="check" /></span>
        <h3 ref={sentHeading} tabIndex={-1}>{t.sent.title}</h3>
        <p>{t.sent.text}</p>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setValues({ name: "", email: "", subject: "", message: "" });
            setDecoy("");
            setErrors({});
            setAlert(null);
            setSent(false);
          }}
        >
          {t.sent.again}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className={f.form}>
      {alert ? <Alert>{alert}</Alert> : null}
      <div className={f.row}>
        <Field label={t.name} htmlFor={id("name")} error={errors.name}>
          <TextInput id={id("name")} name="name" value={values.name} onChange={(e) => set("name")(e.target.value)} autoComplete="name" placeholder={t.namePlaceholder} maxLength={MAX.name} required aria-required="true" invalid={!!errors.name} />
        </Field>
        <Field label={labels.emailLabel} htmlFor={id("email")} error={errors.email}>
          <TextInput id={id("email")} name="email" type="email" dir="ltr" inputMode="email" value={values.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" placeholder={t.emailPlaceholder} maxLength={MAX.email} required aria-required="true" invalid={!!errors.email} />
        </Field>
      </div>
      <Field label={t.subject} htmlFor={id("subject")} error={errors.subject}>
        <TextInput id={id("subject")} name="subject" value={values.subject} onChange={(e) => set("subject")(e.target.value)} placeholder={labels.subjectPlaceholder} maxLength={MAX.subject} required aria-required="true" invalid={!!errors.subject} />
      </Field>
      <Field label={labels.messageLabel} htmlFor={id("message")} error={errors.message}>
        <textarea
          id={id("message")}
          name="message"
          className={f.area}
          rows={6}
          value={values.message}
          onChange={(e) => set("message")(e.target.value)}
          placeholder={labels.messagePlaceholder}
          maxLength={MAX.message}
          required
          aria-required="true"
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? `${id("message")}-err` : undefined}
        />
      </Field>
      {/* decoy: invisible and out of the tab order; a person leaves it empty */}
      <input className={auth.hp} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={decoy} onChange={(e) => setDecoy(e.target.value)} />
      {gate.siteKey ? <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} /> : null}
      <button type="submit" className={`btn btn-primary ${f.submit}`} disabled={busy}>
        {busy ? t.sending : <><Icon name="arrow-right" className="i-sm flip" />{t.send}</>}
      </button>
    </form>
  );
}
