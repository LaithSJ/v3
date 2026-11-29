"use client";

import type { Locale } from "@/i18n/config";
import { isPasskeySupported } from "@/lib/auth/passkey";

export type Result<T = Record<string, unknown>> = { status: number; ok: boolean; code: number; data: T & { field?: string; rules?: string[]; retryAfter?: number } };

/** Calls our own /api/security/* (same origin; the session cookie is httpOnly and never visible here). Never throws. */
export async function secCall<T = Record<string, unknown>>(method: "POST" | "PATCH" | "DELETE", path: string, locale: Locale, body?: Record<string, unknown>): Promise<Result<T>> {
  try {
    const url = method === "DELETE" ? `/api/security${path}?locale=${locale}` : `/api/security${path}`;
    const res = await fetch(url, {
      method,
      headers: method === "DELETE" ? undefined : { "Content-Type": "application/json" },
      body: method === "DELETE" ? undefined : JSON.stringify({ locale, ...body }),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: number; data?: Result<T>["data"] };
    return { status: res.status, ok: res.ok && json.ok === true, code: json.code ?? 0, data: (json.data ?? {}) as Result<T>["data"] };
  } catch {
    return { status: 0, ok: false, code: 0, data: {} as Result<T>["data"] };
  }
}

const toBytes = (b64url: string): ArrayBuffer => {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};
const toB64url = (buf: ArrayBuffer | null | undefined): string | null => {
  if (!buf) return null;
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
// the PHP serializer writes `null` for unset members, which browsers reject
function stripNulls<T>(v: T): T {
  if (Array.isArray(v)) return v.map(stripNulls) as unknown as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, stripNulls(x)])) as T;
  return v;
}

export type AddOutcome = { added: true } | { cancelled: true } | { unsupported: true } | { error: Result };

type Creation = { challenge: string; user: { id: string; [k: string]: unknown }; excludeCredentials?: { id: string; type: string; transports?: string[] }[]; [k: string]: unknown };

/** Add a passkey to this account with the browser's own WebAuthn API. Run it from a click. */
export async function addPasskey(locale: Locale, name: string): Promise<AddOutcome> {
  if (!isPasskeySupported() || !navigator.credentials?.create) return { unsupported: true };
  const asked = await secCall<{ options?: Creation; challengeId?: string }>("POST", "/passkeys/options", locale);
  const options = asked.data.options;
  const challengeId = asked.data.challengeId;
  if (!asked.ok || !options || typeof challengeId !== "string") return { error: asked as Result };

  let cred: PublicKeyCredential | null;
  try {
    const o = stripNulls(options);
    cred = (await navigator.credentials.create({
      publicKey: {
        ...(o as object),
        challenge: toBytes(o.challenge),
        user: { ...o.user, id: toBytes(o.user.id) },
        excludeCredentials: o.excludeCredentials?.map((c) => ({ ...c, id: toBytes(c.id) })),
      } as unknown as PublicKeyCredentialCreationOptions,
    })) as PublicKeyCredential | null;
  } catch {
    return { cancelled: true }; // dismissed, timed out, or this device already has one
  }
  if (!cred) return { cancelled: true };

  const r = cred.response as AuthenticatorAttestationResponse;
  const res = await secCall("POST", "/passkeys", locale, {
    challengeId,
    ...(name.trim() ? { name: name.trim() } : {}),
    credential: {
      id: cred.id,
      rawId: toB64url(cred.rawId),
      type: cred.type,
      authenticatorAttachment: cred.authenticatorAttachment ?? undefined,
      clientExtensionResults: cred.getClientExtensionResults(),
      response: { clientDataJSON: toB64url(r.clientDataJSON), attestationObject: toB64url(r.attestationObject), transports: r.getTransports?.() ?? [] },
    },
  });
  return res.ok ? { added: true } : { error: res };
}
