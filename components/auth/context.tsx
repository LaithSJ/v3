"use client";

import { createContext, useContext } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export type AuthView = "login" | "register" | "forgot";

/** Static inputs every auth screen needs, provided once by `AuthModalProvider` (dictionary and the API's reset rule). */
export type AuthUi = { locale: Locale; t: Dictionary["auth"]; extraSecret: boolean };

export const AuthUiContext = createContext<AuthUi | null>(null);

export function useAuthUi(): AuthUi {
  const ctx = useContext(AuthUiContext);
  if (!ctx) throw new Error("useAuthUi must be used inside <AuthModalProvider>");
  return ctx;
}
