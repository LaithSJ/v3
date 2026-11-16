"use client";

import { useEffect, useRef } from "react";
import s from "./Auth.module.css";

type Api = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Api;
  }
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      loading = null; // allow a retry after a blocked or failed load
      reject(new Error("turnstile"));
    };
    document.head.appendChild(el);
  });
  return loading;
}

/**
 * Cloudflare Turnstile, shown only when the API asks for it (answer 428 with its public site key).
 * `onToken` gets the single-use token, or "" when it expires or the check fails. Bump `resetSignal`
 * after each attempt that used a token: it is spent.
 */
export default function Turnstile({ siteKey, locale, onToken, resetSignal }: { siteKey: string; locale: string; onToken: (token: string) => void; resetSignal: number }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const latest = useRef(onToken);
  useEffect(() => {
    latest.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          theme: "light",
          language: locale,
          callback: (t: string) => latest.current(t),
          "expired-callback": () => latest.current(""),
          "error-callback": () => latest.current(""),
        });
      })
      .catch(() => latest.current(""));
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, [siteKey, locale]);

  useEffect(() => {
    if (resetSignal > 0 && widget.current) window.turnstile?.reset(widget.current);
  }, [resetSignal]);

  return <div ref={box} className={s.turnstile} />;
}
