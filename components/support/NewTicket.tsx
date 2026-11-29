"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import Turnstile from "@/components/auth/Turnstile";
import { useTurnstileGate } from "@/components/auth/gate";
import AttachPicker from "./AttachPicker";
import { fmt } from "@/i18n/fmt";
import { newKey, supportCall } from "@/lib/support/client";
import { CATEGORIES, MAX_BODY, MAX_SUBJECT, ORDER_CATEGORIES, type Category, type SupportCode, type SupportOrder, type Ticket } from "@/lib/support/schemas";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Support.module.css";

/** Open a ticket. The browser names a topic, text, one of the customer's own orders (and, for a code problem, one of their revealed codes by pick) and pictures. */
export default function NewTicket({ locale, t, orders }: { locale: Locale; t: Dictionary["support"]; orders: SupportOrder[] }) {
  const f = t.form;
  const router = useRouter();
  const id = useId();
  const gate = useTurnstileGate();
  const [category, setCategory] = useState<Category | "">("");
  const [subject, setSubject] = useState("");
  const [orderId, setOrderId] = useState("");
  const [codes, setCodes] = useState<SupportCode[] | null>(null);
  const [codeId, setCodeId] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<"count" | "size" | "type" | null>(null);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const key = useRef(""); // one per attempt: a double click or a retry after a lost answer can't open two tickets

  const needsOrder = category !== "" && (ORDER_CATEGORIES as readonly string[]).includes(category);
  const needsCode = category === "code_issue";

  useEffect(() => {
    if (!needsCode || !orderId) return;
    let live = true;
    void supportCall<{ items: SupportCode[] }>("GET", `/orders/${orderId}/codes`, locale).then((r) => live && setCodes(r.data?.items ?? []));
    return () => {
      live = false;
    };
  }, [needsCode, orderId, locale]);

  function failureText(res: Awaited<ReturnType<typeof supportCall>>): string {
    if (res.status === 0) return f.errors.unavailable;
    if (res.status === 401) return f.errors.signedOut;
    if (res.status === 428) return f.errors.turnstile;
    if (res.status === 429) return res.code === 30138 ? f.errors.openLimit : f.errors.tooMany;
    if (res.status === 403 && res.code === 20009) return f.errors.cooldown;
    if (res.status === 404) return f.errors.order;
    if (res.status === 422) return f.errors.fields;
    return f.errors.generic;
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    const next: Record<string, string> = {};
    if (!category) next.category = "required";
    if (needsOrder && !orderId) next.orderId = "required";
    if (needsCode && !codeId) next.codeId = "required";
    if (!message.trim()) next.description = "required";
    if (message.length > MAX_BODY) next.description = "tooLong";
    setFields(next);
    setError("");
    if (Object.keys(next).length) return;

    const form = new FormData();
    form.set("category", category);
    if (subject.trim()) form.set("subject", subject.trim());
    if (needsOrder && orderId) form.set("orderId", orderId);
    if (needsCode && codeId) form.set("codeId", codeId);
    form.set("description", message);
    for (const file of files) form.append("attachments", file);
    const token = gate.spend();
    if (token) form.set("turnstile_token", token);

    setBusy(true);
    const res = await supportCall<{ ticket: Ticket }>("POST", "/tickets", locale, form, (key.current ||= newKey()));
    setBusy(false);
    if (res.ok && res.data) {
      router.push(`${routes.supportTicket(locale, res.data.ticket.ref)}?sent=1`);
      return;
    }
    if (res.siteKey) gate.require(res.siteKey, () => void submit());
    if (res.status === 422) {
      setFields(Object.fromEntries(Object.entries(res.fields).map(([k, v]) => [k, v])));
      key.current = "";
    }
    if (res.fields.attachments === "type") setError(f.errors.type);
    else if (res.fields.attachments === "invalid") setError(f.errors.size);
    else if (res.fields.attachments === "too_many") setError(f.errors.count);
    else setError(failureText(res));
    if (res.status !== 0 && res.status !== 428 && res.status < 500) key.current = "";
  }

  const bad = (k: string) => (fields[k] ? s.invalid : "");
  const problemText = problem === "type" ? f.errors.type : problem === "size" ? f.errors.size : problem === "count" ? f.errors.count : "";

  return (
    <>
      <header className={s.head}>
        <div>
          <h1>{f.title}</h1>
          <p>{f.sub}</p>
        </div>
      </header>
      <form className={s.card} onSubmit={submit} noValidate>
        <p className={s.warn} role="note"><Icon name="shield" className="i-sm" />{f.warning}</p>

        <div className={s.field}>
          <label htmlFor={`${id}-cat`}>{f.category}</label>
          <select id={`${id}-cat`} className={`${s.select} ${bad("category")}`} value={category} onChange={(e) => { setCategory(e.target.value as Category | ""); setFields({}); }} aria-invalid={!!fields.category} aria-required="true">
            <option value="">{f.categoryPick}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
          </select>
          {fields.category ? <p className={s.err}>{f.required}</p> : null}
        </div>

        <div className={s.field}>
          <label htmlFor={`${id}-sub`}>{f.subject}</label>
          <input id={`${id}-sub`} className={`${s.input} ${bad("subject")}`} value={subject} maxLength={MAX_SUBJECT} onChange={(e) => setSubject(e.target.value)} autoComplete="off" aria-describedby={`${id}-subh`} />
          <span className={s.hint} id={`${id}-subh`}>{f.subjectHint}</span>
        </div>

        {category !== "" ? (
          <div className={s.field}>
            <label htmlFor={`${id}-ord`}>{f.order}{needsOrder ? "" : ` (${f.optional})`}</label>
            {orders.length === 0 ? (
              <p className={s.hint}>{f.orderNone}</p>
            ) : (
              <select id={`${id}-ord`} className={`${s.select} ${bad("orderId")}`} value={orderId} onChange={(e) => { setOrderId(e.target.value); setCodes(null); setCodeId(""); }} aria-invalid={!!fields.orderId} aria-required={needsOrder} aria-describedby={`${id}-ordh`}>
                <option value="">{f.orderPick}</option>
                {orders.map((o) => <option key={o.id} value={o.id}>{`${fmt(f.orderLabel, { n: o.number })}${o.title ? ` · ${o.title}` : ""}`}</option>)}
              </select>
            )}
            <span className={s.hint} id={`${id}-ordh`}>{f.orderHint}</span>
            {fields.orderId ? <p className={s.err}>{f.required}</p> : null}
          </div>
        ) : null}

        {needsCode && orderId ? (
          <div className={s.field}>
            <label htmlFor={`${id}-code`}>{f.code}</label>
            {codes === null ? <span className={s.hint}>{t.list.loading}</span> : codes.length === 0 ? <p className={s.hint}>{f.codeNone}</p> : (
              <select id={`${id}-code`} className={`${s.select} ${bad("codeId")}`} value={codeId} onChange={(e) => setCodeId(e.target.value)} aria-invalid={!!fields.codeId} aria-required="true">
                <option value="">{f.codePick}</option>
                {codes.map((c) => <option key={c.id} value={c.id}>{`${c.name} · ${c.masked}`}</option>)}
              </select>
            )}
            <span className={s.hint}>{f.codeHint}</span>
            {fields.codeId ? <p className={s.err}>{f.required}</p> : null}
          </div>
        ) : null}

        <div className={s.field}>
          <label htmlFor={`${id}-msg`}>{f.message}</label>
          <textarea id={`${id}-msg`} className={`${s.area} ${bad("description")}`} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={MAX_BODY} aria-invalid={!!fields.description} aria-required="true" aria-describedby={`${id}-msgh`} />
          <span className={s.hint} id={`${id}-msgh`}>{f.messageHint}</span>
          <span className={s.counter}>{fmt(f.counter, { n: message.length, max: MAX_BODY })}</span>
          {fields.description ? <p className={s.err}>{fields.description === "tooLong" ? f.tooLong : f.required}</p> : null}
        </div>

        <AttachPicker files={files} onChange={setFiles} onProblem={setProblem} t={f} />
        <p className={s.err} role="alert" aria-live="assertive">{problemText}</p>

        {gate.siteKey ? (
          <div className={s.turnstile}>
            <Turnstile siteKey={gate.siteKey} locale={locale} onToken={gate.setToken} resetSignal={gate.resetSignal} />
          </div>
        ) : null}
        <p className={s.formErr} role="alert" aria-live="assertive">{error ? <><Icon name="alert" className="i-sm" />{error}</> : null}</p>

        <div className={s.actions}>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? f.sending : f.submit}</button>
          <Link href={routes.support(locale)} className="btn btn-ghost">{f.cancel}</Link>
        </div>
      </form>
    </>
  );
}
