"use client";

import type { Locale } from "@/i18n/config";
import { FILE_TYPES, MAX_FILES, MAX_FILE_BYTES } from "./schemas";

/** An answer from our own /api/support/* (already filtered by the server). `data` is null when the call failed. */
export type SupportResult<T> = { status: number; ok: boolean; code: number; data: T | null; fields: Record<string, string>; siteKey: string | null; retryAfter: number | null };

type Raw = { ok?: boolean; code?: number; data?: Record<string, unknown> & { fields?: Record<string, string>; site_key?: string; turnstile_required?: boolean } };

/** Calls /api/support/* (same origin, httpOnly session cookie). Never throws. `form` makes it a multipart POST. */
export async function supportCall<T>(method: "GET" | "POST", path: string, locale: Locale, form?: FormData, idempotencyKey?: string): Promise<SupportResult<T>> {
  try {
    let res: Response;
    if (method === "POST" && form) {
      form.set("locale", locale);
      res = await fetch(`/api/support${path}`, { method, body: form, credentials: "same-origin", cache: "no-store", headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined });
    } else {
      res = await fetch(`/api/support${path}${path.includes("?") ? "&" : "?"}locale=${locale}`, { method, credentials: "same-origin", cache: "no-store" });
    }
    const json = (await res.json().catch(() => ({}))) as Raw;
    const ok = res.ok && json.ok === true;
    return {
      status: res.status, ok, code: json.code ?? 0, data: ok ? (json.data as T) : null,
      fields: json.data?.fields && typeof json.data.fields === "object" ? json.data.fields : {},
      siteKey: json.data?.turnstile_required === true && typeof json.data.site_key === "string" ? json.data.site_key : null,
      retryAfter: Number(res.headers.get("retry-after")) || null,
    };
  } catch {
    return { status: 0, ok: false, code: 0, data: null, fields: {}, siteKey: null, retryAfter: null };
  }
}

/** The picture's real type from its first bytes (not its name or the browser's type), or null. */
export async function sniffFile(file: File): Promise<(typeof FILE_TYPES)[number] | null> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** Checks the pictures a customer picked (count, size, real type). Returns the accepted ones and the first problem, if any. */
export async function checkFiles(current: File[], picked: File[]): Promise<{ files: File[]; problem: "count" | "size" | "type" | null }> {
  const files = [...current];
  let problem: "count" | "size" | "type" | null = null;
  for (const f of picked) {
    if (files.length >= MAX_FILES) {
      problem = "count";
      break;
    }
    if (f.size < 1 || f.size > MAX_FILE_BYTES) {
      problem = "size";
      continue;
    }
    if (!(await sniffFile(f))) {
      problem = "type";
      continue;
    }
    files.push(f);
  }
  return { files, problem };
}

export function newKey(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Date and time in the visitor's language with Western digits. */
export function formatWhen(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export function dayKey(iso: string | null): string {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : "";
}
export function formatDay(iso: string | null, locale: Locale): string {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { dateStyle: "medium" }).format(d) : "";
}
export function formatTime(iso: string | null, locale: Locale): string {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { timeStyle: "short" }).format(d) : "";
}
