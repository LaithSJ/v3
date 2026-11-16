"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthResult } from "@/lib/auth/client";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["auth"];

/**
 * The "prove you're human" step the API asks for with a 428. Nothing is shown until then. Once the
 * visitor passes the check, the attempt that was refused is repeated automatically (`later`), and
 * the single-use token is spent and renewed after every attempt (`spend`).
 */
export function useTurnstileGate() {
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [resetSignal, setResetSignal] = useState(0);
  const retry = useRef<(() => void) | null>(null);
  // read through a ref so a retry started from an older render still sees the newest token
  const tokenRef = useRef("");
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  /** Show the check and remember what to repeat once it is passed. */
  const require = useCallback((key: string, repeat: () => void) => {
    setSiteKey(key);
    setToken("");
    retry.current = repeat;
  }, []);

  /** The token for this attempt ("" if none); a fresh one is requested afterwards (tokens work once). */
  const spend = useCallback(() => {
    const t = tokenRef.current;
    if (t) {
      tokenRef.current = "";
      setToken("");
      setResetSignal((n) => n + 1);
    }
    return t;
  }, []);

  useEffect(() => {
    if (token && retry.current) {
      const run = retry.current;
      retry.current = null;
      run();
    }
  }, [token]);

  return { siteKey, token, setToken, resetSignal, require, spend };
}

/** One sentence for failures that look the same everywhere. Form-specific cases are handled by each form first. */
export function commonFailure(res: AuthResult, t: T): string {
  if (res.status === 0) return t.errors.unavailable;
  if (res.status === 429) {
    const m = res.data.retryAfter ? Math.ceil(res.data.retryAfter / 60) : 0;
    return m > 1 ? t.errors.tooMany.replace("{m}", String(m)) : t.errors.tooManyNow;
  }
  if (res.status === 428) return t.errors.turnstile;
  return t.errors.generic;
}
