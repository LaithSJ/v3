"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import AttachPicker from "./AttachPicker";
import StatusChip from "./StatusChip";
import { fmt } from "@/i18n/fmt";
import { dayKey, formatDay, formatTime, newKey, supportCall } from "@/lib/support/client";
import { MAX_BODY, type Ticket } from "@/lib/support/schemas";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Support.module.css";

const REFRESH_MS = 30_000;

/** One ticket's conversation. Message text is rendered as text only (React escapes it; there is no HTML path). */
export default function TicketThread({ locale, t, initial, justSent, homeLabel }: { locale: Locale; t: Dictionary["support"]; initial: Ticket; justSent: boolean; homeLabel: string }) {
  const f = t.form;
  const th = t.thread;
  const id = useId();
  const [ticket, setTicket] = useState<Ticket>(initial);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<"count" | "size" | "type" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(justSent ? th.opened : "");
  const key = useRef("");
  const stream = useRef<HTMLOListElement>(null);
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
  }, []);

  const refresh = useCallback(async () => {
    const res = await supportCall<{ ticket: Ticket }>("GET", `/tickets/${initial.ref}`, locale);
    last.current = Date.now();
    if (res.data) setTicket(res.data.ticket);
  }, [initial.ref, locale]);

  // refresh when the tab regains focus, at most once per 30 s; no timers, no polling
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= REFRESH_MS) void refresh();
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  // the newest message is in view when the chat opens and after every send or refresh
  useEffect(() => {
    const el = stream.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ticket.messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setStatus("");
    if (!body.trim()) return setError(f.required);
    if (body.length > MAX_BODY) return setError(f.tooLong);
    const form = new FormData();
    form.set("body", body);
    for (const file of files) form.append("attachments", file);
    setBusy(true);
    const res = await supportCall<{ ticket: Ticket }>("POST", `/tickets/${ticket.ref}/reply`, locale, form, (key.current ||= newKey()));
    setBusy(false);
    last.current = Date.now();
    if (res.ok && res.data) {
      setTicket(res.data.ticket);
      setBody("");
      setFiles([]);
      setProblem(null);
      setStatus(th.sent);
      key.current = "";
      return;
    }
    if (res.fields.attachments === "type") setError(f.errors.type);
    else if (res.fields.attachments) setError(f.errors.size);
    else if (res.status === 0) setError(f.errors.unavailable);
    else if (res.status === 401) setError(f.errors.signedOut);
    else if (res.status === 429) setError(f.errors.tooMany);
    else if (res.code === 30135) setError(th.errors.tooLong);
    else if (res.code === 30136) setError(th.errors.closedLong);
    else if (res.status === 403 && res.code === 20009) setError(f.errors.cooldown);
    else setError(th.errors.generic);
    if (res.status !== 0 && res.status < 500) key.current = "";
  }

  const closed = ticket.status === "closed";
  const problemText = problem === "type" ? f.errors.type : problem === "size" ? f.errors.size : problem === "count" ? f.errors.count : "";
  return (
    <>
      <nav className={s.crumbs} aria-label={t.title}>
        <Link href={routes.home(locale)}>{homeLabel}</Link>
        <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
        <Link href={routes.support(locale)}>{t.crumb}</Link>
        <Icon name="chevron-right" className={`i-sm ${s.flip}`} />
        <span aria-current="page" className={s.ref}>{ticket.ref}</span>
      </nav>
      <section className={s.chat} aria-label={ticket.subject}>
        <header className={s.chatHead}>
          <span className={s.avatar} aria-hidden="true"><Icon name="headset" className="i-sm" /></span>
          <div className={s.chatTitle}>
            <h1>{ticket.subject}</h1>
            <p>
              <span className={s.ref}>{ticket.ref}</span> · {t.categories[ticket.category]}
              {ticket.order ? <> · <Link href={routes.order(locale, ticket.order.id)} className={s.ref}>{th.order} {ticket.order.number}</Link></> : null}
              {ticket.code ? <> · <span className={s.ref}>{ticket.code}</span></> : null}
            </p>
          </div>
          <StatusChip status={ticket.status} label={t.status[ticket.status]} />
        </header>

        <div className={s.note} role="status" aria-live="polite">{status || t.statusHelp[ticket.status]}</div>

        <ol className={s.stream} aria-label={t.title} ref={stream} tabIndex={0}>
          {ticket.messages.map((m, i) => {
            const day = dayKey(m.createdAt);
            const showDay = i === 0 || day !== dayKey(ticket.messages[i - 1].createdAt);
            const you = m.from === "you";
            return (
              <li key={i} className={s.row2}>
                {showDay && day ? <div className={s.day}><span>{formatDay(m.createdAt, locale)}</span></div> : null}
                <div className={`${s.msg} ${you ? s.you : s.support}`}>
                  {!you ? <span className={s.avatar} aria-hidden="true"><Icon name="headset" className="i-sm" /></span> : null}
                  <div className={s.col}>
                    <span className={s.sr}>{you ? th.you : th.support}</span>
                    {!you ? <b className={s.name}>{th.support}</b> : null}
                    <div className={s.bubble}>{m.body}</div>
                    {m.attachments.map((a) => {
                      const src = `/api/support/tickets/${ticket.ref}/attachments/${a.id}`;
                      return (
                        <figure key={a.id} className={s.shot}>
                          {/* the customer's own picture, re-encoded by the API and served only through the signed-in route: next/image does not apply */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt={fmt(th.imageAlt, { name: a.name })} loading="lazy" />
                          <figcaption>
                            <a href={src} download aria-label={fmt(th.download, { name: a.name })}>
                              <Icon name="receipt" className="i-xs" />
                              {a.name}
                            </a>
                          </figcaption>
                        </figure>
                      );
                    })}
                    <time className={s.time} dateTime={m.createdAt ?? undefined}>{formatTime(m.createdAt, locale)}</time>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        {ticket.canReply ? (
          <form className={s.composer} onSubmit={send} noValidate>
            <p className={s.safe} role="note"><Icon name="shield" className="i-xs" />{f.warning}</p>
            {closed ? <p className={s.safe}>{th.closedNote}</p> : null}
            <div className={s.inputRow}>
              <AttachPicker compact files={files} onChange={setFiles} onProblem={setProblem} t={f} />
              <textarea
                id={`${id}-r`}
                className={s.chatInput}
                rows={1}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
                }}
                maxLength={MAX_BODY}
                placeholder={th.replyPlaceholder}
                aria-label={th.replyLabel}
                aria-required="true"
              />
              <button type="submit" className={s.sendBtn} disabled={busy} aria-label={busy ? th.sending : closed ? th.reopen : th.send}>
                <Icon name="arrow-right" className={`i-sm ${s.flip}`} />
              </button>
            </div>
            <div className={s.composerFoot}>
              <span className={s.counter}>{fmt(f.counter, { n: body.length, max: MAX_BODY })}</span>
              <button type="button" className={s.linkBtn} onClick={() => void refresh()}>{th.refresh}</button>
            </div>
            <p className={s.err} role="alert" aria-live="assertive">{problemText}</p>
            <p className={s.formErr} role="alert" aria-live="assertive">{error ? <><Icon name="alert" className="i-sm" />{error}</> : null}</p>
          </form>
        ) : (
          <p className={s.note} role="status">{th.cantReply}</p>
        )}
      </section>
    </>
  );
}
