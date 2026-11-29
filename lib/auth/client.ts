"use client";

import type { Locale } from "@/i18n/config";

/** Answer of a /api/auth call, as the browser sees it (the server already filtered it). */
export type AuthResult = {
  status: number;
  ok: boolean;
  code: number;
  message: string | null;
  data: { turnstile_required?: boolean; site_key?: string; rules?: string[]; verified?: boolean; retryAfter?: number; user?: AuthUser; twoFactor?: TwoFactorStep; recoveryCodes?: string[]; otpauthUri?: string; secret?: string; qr?: string; resetAt?: string } & Record<string, unknown>;
};
/** What a half-finished sign-in needs next: the authenticator's code, or setting the app up first. */
export type TwoFactorStep = "required" | "enrol";
export type AuthUser = { id: number; name: string; email: string; balance: number };

/** POST to our own /api/auth/* (same origin; the session cookie is httpOnly and never visible here). */
export async function authPost(path: string, locale: Locale, body: Record<string, unknown> = {}): Promise<AuthResult> {
  try {
    const res = await fetch(`/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale, ...body }),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as Partial<AuthResult>;
    return { status: res.status, ok: res.ok && json.ok === true, code: json.code ?? 0, message: json.message ?? null, data: json.data ?? {} };
  } catch {
    return { status: 0, ok: false, code: 0, message: null, data: {} };
  }
}

/** The names of password rules the form shows live (guidance only; the server decides). */
export function passwordScore(value: string): { score: number; rules: Record<"len" | "case" | "num" | "sym", boolean> } {
  const rules = {
    len: value.length >= 8,
    case: /[a-z]/.test(value) && /[A-Z]/.test(value),
    num: /\d/.test(value),
    sym: /[^A-Za-z0-9]/.test(value),
  };
  let score = Object.values(rules).filter(Boolean).length;
  if (value.length >= 16) score = Math.max(score, 3); // a long passphrase is fine without a character mix
  return { score: value ? score : 0, rules };
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Context sent with registration only: a random per-browser id, the time zone and a hashed fingerprint. Never trusted by the server, only used to spot repeat accounts. */
export async function deviceSignals(): Promise<{ device_id?: string; device_fingerprint?: string; device_timezone?: string }> {
  const out: { device_id?: string; device_fingerprint?: string; device_timezone?: string } = {};
  try {
    let id = localStorage.getItem("egiftly_device_id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("egiftly_device_id", id);
    }
    out.device_id = id;
  } catch {
    /* storage unavailable (private mode): skip */
  }
  try {
    out.device_timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    /* ignore */
  }
  try {
    const FingerprintJS = (await import("@fingerprintjs/fingerprintjs")).default;
    out.device_fingerprint = (await (await FingerprintJS.load()).get()).visitorId;
  } catch {
    /* blocked or failed: registration must never depend on it */
  }
  return out;
}

let recaptchaLoading: Promise<void> | null = null;

/** reCAPTCHA v3 token for an action, or "" if it can't be had (no key, script blocked, timeout). The server decides what an empty token means. */
export async function recaptchaToken(action: string): Promise<string> {
  const key = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!key) return "";
  try {
    type Grecaptcha = { ready: (cb: () => void) => void; execute: (key: string, o: { action: string }) => Promise<string> };
    const w = window as unknown as { grecaptcha?: Grecaptcha };
    recaptchaLoading ??= new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(key)}`;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("recaptcha"));
      document.head.appendChild(s);
    });
    await Promise.race([recaptchaLoading, new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), 6000))]);
    const g = w.grecaptcha;
    if (!g) return "";
    await new Promise<void>((r) => g.ready(r));
    return await Promise.race([g.execute(key, { action }), new Promise<string>((r) => setTimeout(() => r(""), 6000))]);
  } catch {
    return "";
  }
}
