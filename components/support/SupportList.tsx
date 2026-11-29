"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import StatusChip from "./StatusChip";
import { fmt } from "@/i18n/fmt";
import { formatWhen, supportCall } from "@/lib/support/client";
import { STATUSES, type TicketList } from "@/lib/support/schemas";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Support.module.css";

const REFRESH_MS = 30_000;

/** The customer's tickets: status chips with counts, search, paging. Refreshes when the tab regains focus (at most every 30 s). */
export default function SupportList({ locale, t, initial }: { locale: Locale; t: Dictionary["support"]; initial: TicketList }) {
  const [list, setList] = useState<TicketList>(initial);
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
  }, []);
  const query = useRef({ status: "", q: "", page: 1 });
  const seq = useRef(0);

  const load = useCallback(async (next: { status: string; q: string; page: number }) => {
    query.current = next;
    const mine = ++seq.current;
    setBusy(true);
    const qs = new URLSearchParams();
    if (next.status) qs.set("status", next.status);
    if (next.q.trim()) qs.set("q", next.q.trim());
    if (next.page > 1) qs.set("page", String(next.page));
    const res = await supportCall<TicketList>("GET", `/tickets${qs.size ? `?${qs}` : ""}`, locale);
    if (mine !== seq.current) return; // a newer request owns the screen
    setBusy(false);
    last.current = Date.now();
    if (res.data) {
      setList(res.data);
      setError(false);
    } else setError(true);
  }, [locale]);

  // typing in the search box waits a moment instead of asking on every key
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.setTimeout(() => void load({ status, q, page: 1 }), 350);
    return () => window.clearTimeout(id);
  }, [q, status, load]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= REFRESH_MS) void load(query.current);
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const tl = t.list;
  const filtered = status !== "" || q.trim() !== "";
  return (
    <>
      <header className={s.head}>
        <div>
          <h1>{t.title}</h1>
          <p>{t.sub}</p>
        </div>
        <Link href={routes.supportNew(locale)} className="btn btn-primary btn-sm">
          <Icon name="plus" className="i-sm" />
          {t.new}
        </Link>
      </header>

      {list.counts.all > 0 || filtered ? (
        <>
          <div className={s.chips} role="group" aria-label={tl.filters}>
            {(["", ...STATUSES] as const).map((k) => (
              <button key={k || "all"} type="button" className={s.chip} aria-pressed={status === k} onClick={() => setStatus(k)}>
                {t.status[k || "all"]}
                <small>{list.counts[k || "all"]}</small>
              </button>
            ))}
          </div>
          <div className={s.search}>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 60))} placeholder={tl.search} aria-label={tl.searchLabel} maxLength={60} autoComplete="off" />
          </div>
        </>
      ) : null}

      <div aria-live="polite" aria-busy={busy} className={busy ? s.busy : undefined}>
        {error ? (
          <div className={s.empty} role="alert">
            <span className={s.emptyIc}><Icon name="alert" className="i-lg" /></span>
            <b>{t.loadError}</b>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(query.current)}>{t.retry}</button>
          </div>
        ) : list.items.length === 0 ? (
          <div className={s.empty}>
            <span className={s.emptyIc}><Icon name="headset" className="i-lg" /></span>
            <b>{filtered ? tl.noMatch : tl.empty}</b>
            {filtered ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQ(""); setStatus(""); }}>{tl.clear}</button>
            ) : (
              <>
                <p>{tl.emptyBody}</p>
                <Link href={routes.supportNew(locale)} className="btn btn-primary btn-sm">{t.new}</Link>
              </>
            )}
          </div>
        ) : (
          <ul className={s.list}>
            {list.items.map((it) => (
              <li key={it.ref}>
                <Link href={routes.supportTicket(locale, it.ref)} className={s.row}>
                  <span className={s.rowTop}>
                    <span className={s.rowTitle}>{it.subject}</span>
                    <StatusChip status={it.status} label={t.status[it.status]} />
                  </span>
                  <span className={s.rowMeta}>
                    <span className={s.ref}>{it.ref}</span>
                    <span>{t.categories[it.category]}</span>
                    {it.orderId ? <span>{fmt(tl.order, { n: it.orderId })}</span> : null}
                    <span>{tl.updated} {formatWhen(it.updatedAt, locale)}</span>
                    {it.lastFrom ? <span>{it.lastFrom === "you" ? tl.youLast : tl.supportLast}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {list.pages > 1 ? (
        <nav className={s.pager} aria-label={tl.page.replace("{n}", String(list.page)).replace("{total}", String(list.pages))}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={list.page <= 1 || busy} onClick={() => void load({ ...query.current, page: list.page - 1 })}>{tl.prev}</button>
          <span>{fmt(tl.page, { n: list.page, total: list.pages })}</span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={list.page >= list.pages || busy} onClick={() => void load({ ...query.current, page: list.page + 1 })}>{tl.next}</button>
        </nav>
      ) : null}
    </>
  );
}
