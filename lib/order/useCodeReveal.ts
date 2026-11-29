"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkoutCall } from "@/lib/checkout/client";
import type { CodesInfo, OrderCode, Revealed } from "@/lib/order/schemas";
import type { Locale } from "@/i18n/config";

export const ORDER_API = "/api/order";
const CODES_POLL_MS = 3000;
const CODES_MAX_HITS = 100;

export type CodeCounts = Pick<CodesInfo, "orderPurchasedCodesQuantity" | "orderPendingCodesQuantity" | "orderCancelledCodesQuantity" | "newCodesReadyCount"> & { fetching: boolean; loaded: boolean };

/**
 * The one-time reveal flow of an order's codes, shared by the order page and the "My orders" panel. The browser asks how many
 * codes are ready (never a value), gets a one-time token with that answer, and only trades the token for the values when the
 * customer chooses to: also for an order revealed in an earlier visit (no value is loaded when a page opens). Values live in this
 * hook's state only: never in a list, a URL or storage. A token the page outlived (15 minutes) is replaced and the click retried once.
 *
 * `enabled` false pauses everything (a panel whose order is not delivered yet); give the component that uses it `key={orderId}` so another order starts clean (values included).
 */
export function useCodeReveal({ orderId, locale, enabled = true, errorText }: { orderId: number; locale: Locale; enabled?: boolean; errorText: string }) {
  const [codes, setCodes] = useState<OrderCode[]>([]);
  const [counts, setCounts] = useState<CodeCounts>({ fetching: true, loaded: false });
  const [token, setToken] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set()); // positions whose value is unmasked
  const [copied, setCopied] = useState<number | null>(null);
  const count = useRef(0);
  const hits = useRef(0);

  const reveal = useCallback(async (tk: string, onlyAlreadySeen: boolean): Promise<OrderCode[] | null> => {
    const res = await checkoutCall<Revealed>("POST", "/codes/reveal", locale, { orderId, revealToken: tk, onlyAlreadySeen }, ORDER_API);
    if (res.ok && res.data) {
      const list = res.data.orderCodes;
      count.current = list.length;
      setCodes(list);
      setToken(res.data.revealToken);
      setCounts((p) => ({ ...p, newCodesReadyCount: res.data!.newCodesReadyCount ?? 0, orderPendingCodesQuantity: res.data!.orderPendingCodesQuantity, orderCancelledCodesQuantity: res.data!.orderCancelledCodesQuantity }));
      return list;
    }
    if (!onlyAlreadySeen) setError(res.message || errorText);
    return null;
  }, [locale, orderId, errorText]);

  const refresh = useCallback(async () => {
    const res = await checkoutCall<CodesInfo>("GET", `/codes/info?id=${orderId}`, locale, undefined, ORDER_API);
    if (!res.ok || !res.data) return null;
    const d = res.data;
    setCounts({ orderPurchasedCodesQuantity: d.orderPurchasedCodesQuantity, orderPendingCodesQuantity: d.orderPendingCodesQuantity, orderCancelledCodesQuantity: d.orderCancelledCodesQuantity, newCodesReadyCount: d.newCodesReadyCount, fetching: d.fetchOrderCodes, loaded: true });
    // Only the counts and a fresh token come back here. Code values are fetched when the customer clicks Reveal or Copy, never when a
    // page opens, so an order that was revealed in an earlier visit does not put its codes in this browser until they are asked for.
    setToken(d.revealToken);
    return d;
  }, [orderId, locale]);

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      hits.current += 1;
      const d = await refresh();
      if (stop) return;
      if ((d && !d.fetchOrderCodes) || hits.current >= CODES_MAX_HITS) return;
      timer = setTimeout(tick, CODES_POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [refresh, enabled]);

  const ready = counts.orderPurchasedCodesQuantity ?? 0;

  /** Fetch the values of every code not fetched yet (what the one-time token allows); resolves with the full list. */
  const fetchAll = useCallback(async (): Promise<OrderCode[] | null> => {
    if (count.current >= ready && count.current > 0) return codes;
    if (!token || revealing) return null;
    setRevealing(true);
    setError(null);
    let list = await reveal(token, false);
    if (!list) {
      // the one-time token lasts 15 minutes: if the page was left open longer, get a fresh one and try once more
      const d = await refresh();
      if (d?.revealToken) list = await reveal(d.revealToken, false);
    }
    setRevealing(false);
    return list;
  }, [token, revealing, reveal, refresh, ready, codes]);

  const toggle = async (i: number) => {
    if (shown.has(i)) return setShown((p) => { const n = new Set(p); n.delete(i); return n; });
    const list = await fetchAll();
    if (list && list[i]) setShown((p) => new Set(p).add(i));
  };
  const toggleAll = async (total: number) => {
    if (total > 0 && shown.size >= total) return setShown(new Set());
    const list = await fetchAll();
    if (list) setShown(new Set(list.map((_, i) => i)));
  };
  const copy = async (i: number, which: "code" | "serial") => {
    const list = await fetchAll();
    const x = list?.[i];
    if (!x) return;
    setShown((p) => new Set(p).add(i));
    try {
      await navigator.clipboard.writeText(which === "code" ? x.codeCardNumber : x.codeSerialNumber);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked: the value stays selectable on screen */
    }
  };
  const print = async () => {
    const list = await fetchAll();
    if (!list) return;
    setShown(new Set(list.map((_, i) => i)));
    setTimeout(() => window.print(), 80);
  };

  return { codes, counts, ready, revealing, error, shown, copied, toggle, toggleAll, copy, print };
}
