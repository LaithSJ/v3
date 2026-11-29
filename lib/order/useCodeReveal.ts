"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkoutCall } from "@/lib/checkout/client";
import { passkeyAssertion } from "@/lib/auth/passkey";
import type { CancelledCode, CodesInfo, OrderCode, Revealed } from "@/lib/order/schemas";
import type { Locale } from "@/i18n/config";

export const ORDER_API = "/api/order";
const CODES_POLL_MS = 3000;
const CODES_MAX_HITS = 100;

export type CodeCounts = Pick<CodesInfo, "orderPurchasedCodesQuantity" | "orderPendingCodesQuantity" | "orderCancelledCodesQuantity" | "newCodesReadyCount"> & { fetching: boolean; loaded: boolean; cancelledCodes?: CancelledCode[] };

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
  // Accounts with an authenticator app or a passkey must prove it is them before any code is shown (API code 30120).
  const [methods, setMethods] = useState<("totp" | "passkey")[]>(["totp"]);
  const [needProof, setNeedProof] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);
  const [proofError, setProofError] = useState<"invalid" | "passkey" | "tooMany" | "generic" | null>(null);
  const blocked = useRef(false); // the last reveal was refused for want of proof (so a fresh token would not help)
  const again = useRef<(() => void) | null>(null); // what the customer was doing when the proof was asked for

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
    if (res.code === 30120) {
      blocked.current = true;
      setNeedProof(true);
      return null;
    }
    if (!onlyAlreadySeen) setError(res.message || errorText);
    return null;
  }, [locale, orderId, errorText]);

  const refresh = useCallback(async () => {
    const res = await checkoutCall<CodesInfo>("GET", `/codes/info?id=${orderId}`, locale, undefined, ORDER_API);
    if (!res.ok || !res.data) return null;
    const d = res.data;
    setCounts({ orderPurchasedCodesQuantity: d.orderPurchasedCodesQuantity, orderPendingCodesQuantity: d.orderPendingCodesQuantity, orderCancelledCodesQuantity: d.orderCancelledCodesQuantity, newCodesReadyCount: d.newCodesReadyCount, fetching: d.fetchOrderCodes, loaded: true, cancelledCodes: d.cancelledCodes ?? [] });
    // Only the counts and a fresh token come back here. Code values are fetched when the customer clicks Reveal or Copy, never when a
    // page opens, so an order that was revealed in an earlier visit does not put its codes in this browser until they are asked for.
    setToken(d.revealToken);
    if (d.stepUp?.methods.length) setMethods(d.stepUp.methods);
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
    blocked.current = false;
    let list = await reveal(token, false);
    if (!list && !blocked.current) {
      // the one-time token lasts 15 minutes: if the page was left open longer, get a fresh one and try once more
      const d = await refresh();
      if (d?.revealToken) list = await reveal(d.revealToken, false);
    }
    setRevealing(false);
    return list;
  }, [token, revealing, reveal, refresh, ready, codes]);

  const toggle = async (i: number) => {
    again.current = () => void toggle(i);
    if (shown.has(i)) return setShown((p) => { const n = new Set(p); n.delete(i); return n; });
    const list = await fetchAll();
    if (list && list[i]) setShown((p) => new Set(p).add(i));
  };
  const toggleAll = async (total: number) => {
    again.current = () => void toggleAll(total);
    if (total > 0 && shown.size >= total) return setShown(new Set());
    const list = await fetchAll();
    if (list) setShown(new Set(list.map((_, i) => i)));
  };
  /** Copies a code that is already shown on screen. A masked code cannot be copied: it has to be revealed first (that is what asks for the proof). */
  const copy = async (i: number, which: "code" | "serial") => {
    const x = shown.has(i) ? codes[i] : undefined;
    if (!x) return;
    try {
      await navigator.clipboard.writeText(which === "code" ? x.codeCardNumber : x.codeSerialNumber);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked: the value stays selectable on screen */
    }
  };
  const print = async () => {
    again.current = () => void print();
    const list = await fetchAll();
    if (!list) return;
    setShown(new Set(list.map((_, i) => i)));
    setTimeout(() => window.print(), 80);
  };

  /** The proof was accepted: close the prompt and do what the customer had asked for. */
  const proved = () => {
    setNeedProof(false);
    setProofError(null);
    blocked.current = false;
    const next = again.current;
    again.current = null;
    next?.();
  };
  const failedProof = (res: { status: number; code: number }, passkey = false) => {
    setProofError(res.status === 429 ? "tooMany" : res.code === 30101 ? "invalid" : passkey && (res.status === 401 || res.status === 422) ? "passkey" : "generic");
  };
  const proof = {
    needed: needProof,
    methods,
    busy: proofBusy,
    error: proofError,
    async code(value: { code: string } | { recoveryCode: string }) {
      if (proofBusy) return;
      setProofBusy(true);
      setProofError(null);
      const res = await checkoutCall<{ fresh: boolean }>("POST", "/stepup/totp", locale, value, ORDER_API);
      setProofBusy(false);
      if (res.ok) proved();
      else failedProof(res);
    },
    async passkey() {
      if (proofBusy) return;
      setProofBusy(true);
      setProofError(null);
      const asked = await checkoutCall<{ options: Record<string, unknown>; challengeId: string }>("POST", "/stepup/passkey/options", locale, {}, ORDER_API);
      if (!asked.ok || !asked.data) {
        setProofBusy(false);
        return failedProof(asked, true);
      }
      const credential = await passkeyAssertion(asked.data.options as Parameters<typeof passkeyAssertion>[0]);
      if (!credential) {
        setProofBusy(false); // dismissed: nothing to report
        return;
      }
      const res = await checkoutCall<{ fresh: boolean }>("POST", "/stepup/passkey", locale, { challengeId: asked.data.challengeId, credential }, ORDER_API);
      setProofBusy(false);
      if (res.ok) proved();
      else failedProof(res, true);
    },
    cancel() {
      setNeedProof(false);
      setProofError(null);
      again.current = null;
    },
  };

  return { codes, counts, ready, revealing, error, shown, copied, toggle, toggleAll, copy, print, proof };
}
