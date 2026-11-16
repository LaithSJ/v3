"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authPost, type AuthUser } from "@/lib/auth/client";
import type { Locale } from "@/i18n/config";

type Ctx = {
  /** undefined until the first answer; null when signed out. */
  user: AuthUser | null | undefined;
  setUser: (u: AuthUser | null) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

/**
 * Who is signed in. The session itself is an httpOnly cookie this code cannot see, so it asks
 * /api/auth/me once after the page loads. The page shell stays static and cacheable; only the
 * account button waits for the answer.
 */
export function AuthProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
      const json = (await res.json().catch(() => null)) as { data?: { user?: AuthUser } } | null;
      setUser(res.ok && json?.data?.user ? json.data.user : null);
    } catch {
      setUser((u) => (u === undefined ? null : u)); // offline: keep what we knew
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time session lookup after hydration
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await authPost("/logout", locale);
    setUser(null);
  }, [locale]);

  const value = useMemo(() => ({ user, setUser, refresh, logout }), [user, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
