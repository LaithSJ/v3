"use client";

/**
 * Google sign-in without a library: Google Identity Services' "authorization code" popup. The popup
 * only yields a one-time code; the backend exchanges it (the client secret never leaves it), so no
 * Google token is ever held in the browser.
 */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

type CodeResponse = { code?: string; error?: string };
type CodeClient = { requestCode: () => void };
type Gis = {
  accounts: {
    oauth2: {
      initCodeClient: (c: { client_id: string; scope: string; ux_mode: "popup"; callback: (r: CodeResponse) => void; error_callback: (e: { type?: string }) => void }) => CodeClient;
    };
  };
};
declare global {
  interface Window {
    google?: Gis;
  }
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "https://accounts.google.com/gsi/client";
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      loading = null; // blocked or offline: allow a retry
      reject(new Error("gsi"));
    };
    document.head.appendChild(el);
  });
  return loading;
}

/** Warm the script up (hover/focus) so the popup opens inside the click's user gesture. */
export function preloadGoogle(): void {
  if (GOOGLE_CLIENT_ID) void load().catch(() => {});
}

export type GoogleResult = { code: string } | { cancelled: true } | { failed: true };

/** Opens Google's consent popup. Call from a click handler (popup blockers). */
export async function googleCode(): Promise<GoogleResult> {
  try {
    await load();
    const oauth = window.google?.accounts.oauth2;
    if (!oauth) return { failed: true };
    return await new Promise<GoogleResult>((resolve) => {
      oauth
        .initCodeClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: "openid email profile",
          ux_mode: "popup",
          callback: (r) => resolve(r.code ? { code: r.code } : r.error === "access_denied" ? { cancelled: true } : { failed: true }),
          error_callback: (e) => resolve(e.type === "popup_closed" ? { cancelled: true } : { failed: true }),
        })
        .requestCode();
    });
  } catch {
    return { failed: true };
  }
}
