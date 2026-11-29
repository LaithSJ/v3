"use client";

import { authPost, type AuthResult } from "./client";
import type { Locale } from "@/i18n/config";

/**
 * Passkey sign-in with the browser's own WebAuthn API (no library). The backend always issues a
 * "discoverable" challenge, so the browser lists the passkeys it holds for this site and the visitor
 * picks one; the signed answer goes back through our server, which starts the session cookie.
 */
export function isPasskeySupported(): boolean {
  try {
    return typeof window !== "undefined" && !!window.PublicKeyCredential && !!navigator.credentials?.get;
  } catch {
    return false;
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

type Options = { challenge: string; allowCredentials?: { id: string; type: string; transports?: string[] }[]; [k: string]: unknown };

export type PasskeyOutcome = { result: AuthResult } | { cancelled: true } | { unsupported: true };

/** Run from a click. `result` is the server's answer to the options request or, if that went fine, to the sign-in. */
export async function passkeySignIn(locale: Locale, turnstileToken?: string): Promise<PasskeyOutcome> {
  if (!isPasskeySupported()) return { unsupported: true };
  const asked = await authPost("/passkey/options", locale, turnstileToken ? { turnstile_token: turnstileToken } : {});
  const options = asked.data.options as Options | undefined;
  const challengeId = asked.data.challenge_id;
  if (!asked.ok || !options || typeof challengeId !== "string") return { result: asked };

  const credential = await passkeyAssertion(options);
  if (!credential) return { cancelled: true }; // dismissed, timed out or no matching passkey: nothing to report
  const result = await authPost("/passkey/login", locale, { challenge_id: challengeId, credential });
  return { result };
}

/** Asks the browser for a signed answer to a passkey challenge; null when it was dismissed, timed out or nothing matched. Run from a click. */
export async function passkeyAssertion(options: Options): Promise<Record<string, unknown> | null> {
  let cred: PublicKeyCredential | null;
  try {
    const o = stripNulls(options);
    cred = (await navigator.credentials.get({
      publicKey: {
        ...(o as object),
        challenge: toBytes(o.challenge),
        allowCredentials: o.allowCredentials?.map((c) => ({ ...c, id: toBytes(c.id) })) as PublicKeyCredentialDescriptor[] | undefined,
      } as PublicKeyCredentialRequestOptions,
    })) as PublicKeyCredential | null;
  } catch {
    return null;
  }
  if (!cred) return null;
  const r = cred.response as AuthenticatorAssertionResponse;
  return {
    id: cred.id,
    rawId: toB64url(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment ?? undefined,
    clientExtensionResults: cred.getClientExtensionResults(),
    response: { clientDataJSON: toB64url(r.clientDataJSON), authenticatorData: toB64url(r.authenticatorData), signature: toB64url(r.signature), userHandle: toB64url(r.userHandle) },
  };
}
