"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSite } from "@/components/providers/SiteProvider";
import { safeNext } from "@/lib/auth/next";
import { routes } from "@/lib/routes";
import { AuthUiContext, useAuthUi, type AuthView } from "./context";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export type OpenOptions = {
  /** Same-origin locale path to go to after signing in (checked with `safeNext`). Omit to stay on the current page. */
  next?: string;
  /** Runs after a successful sign-in or registration, once the modal has closed. */
  onSuccess?: () => void;
  /** Element to give focus back to on close. Defaults to the focused element at the time of `open`. */
  returnTo?: HTMLElement | null;
};

type Request = OpenOptions & { view: AuthView; id: number; opener: HTMLElement | null };

type Ctx = {
  /** Open the sign-in / registration dialog over the current page. */
  open: (view?: AuthView, options?: OpenOptions) => void;
  close: () => void;
  /** Start loading the dialog's code (call on hover/focus of a sign-in trigger). */
  preload: () => void;
  isOpen: boolean;
};

const AuthModalContext = createContext<Ctx | null>(null);

// the dialog (and everything it pulls in) is a separate chunk, fetched on first use or on hover/focus of a trigger
const loadModal = () => import("./AuthModal");
const AuthModal = dynamic(loadModal, { ssr: false });

// /login and /register are still standalone pages; /forgot-password is not (the proxy sends it to `/{locale}?auth=forgot`, see below)
const AUTH_PAGE = /^\/(en|ar)\/(login|register)(\/|$)/;

export function AuthModalProvider({ locale, t, extraSecret, children }: { locale: Locale; t: Dictionary["auth"]; extraSecret: boolean; children: ReactNode }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const [req, setReq] = useState<Request | null>(null);
  const reqRef = useRef<Request | null>(null);
  const seq = useRef(0);

  const preload = useCallback(() => void loadModal(), []);

  const open = useCallback((view: AuthView = "login", options: OpenOptions = {}) => {
    const opener = options.returnTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const r: Request = { ...options, view, id: ++seq.current, opener };
    reqRef.current = r;
    setReq(r);
  }, []);

  const close = useCallback(() => {
    reqRef.current = null;
    setReq(null);
  }, []);

  /** Signed in (or registered and verified): close, re-ask the server who we are, then run what was waiting. */
  const complete = useCallback(() => {
    const r = reqRef.current;
    close();
    void refresh();
    r?.onSuccess?.();
    if (r?.next) router.push(safeNext(r.next, locale));
  }, [close, refresh, router, locale]);

  // `/{locale}?auth=forgot[&next=...]` (what /forgot-password in an email or bookmark turns into, see proxy.ts) opens the
  // reset dialog over the home page; the two params are then dropped from the address so a reload or a share doesn't reopen it
  const fromAddress = useRef(false);
  useEffect(() => {
    if (fromAddress.current) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("auth") !== "forgot") return;
    fromAddress.current = true;
    const next = url.searchParams.get("next") ?? undefined;
    url.searchParams.delete("auth");
    url.searchParams.delete("next");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    open("forgot", { next: next ? safeNext(next, locale) : undefined, returnTo: document.getElementById("main") });
  }, [open, locale]);

  const ctx = useMemo<Ctx>(() => ({ open, close, preload, isOpen: req !== null }), [open, close, preload, req]);
  const ui = useMemo(() => ({ locale, t, extraSecret }), [locale, t, extraSecret]);

  return (
    <AuthUiContext.Provider value={ui}>
      <AuthModalContext.Provider value={ctx}>
        {children}
        {req ? (
          <AuthModal key={req.id} view={req.view} opener={req.opener} onClose={close} onDone={complete} />
        ) : null}
      </AuthModalContext.Provider>
    </AuthUiContext.Provider>
  );
}

export function useAuthModal(): Ctx {
  const ctx = useContext(AuthModalContext);
  if (!ctx) throw new Error("useAuthModal must be used inside <AuthModalProvider>");
  return ctx;
}

/**
 * Props for a sign-in / register / forgot-password link. The real `href` stays (open in a new tab, no-JS, crawlers);
 * a plain click opens the dialog instead. On the auth pages themselves the link just navigates. Sign-in and register
 * links do nothing for a signed-in visitor; the reset link works signed in too (Security page, accounts that sign in with Google).
 */
export function useAuthLink(view: AuthView, options: OpenOptions & { before?: () => void } = {}) {
  const { open, preload } = useAuthModal();
  const { user } = useAuth();
  const pathname = usePathname();
  const { locale } = useAuthUi();
  const { next, onSuccess, before } = options;
  const back = safeNext(next ?? pathname, locale);
  const href = view === "forgot" ? routes.forgotPassword(locale) : (view === "login" ? routes.login : routes.register)(locale, back === `/${locale}` ? undefined : back);
  return {
    href,
    prefetch: false as const, // a plain click opens the dialog; don't fetch the page's code ahead of time
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (AUTH_PAGE.test(pathname) || (user && view !== "forgot")) return;
      e.preventDefault();
      before?.();
      open(view, { next, onSuccess });
    },
    onMouseEnter: preload,
    onFocus: preload,
  };
}

/**
 * For buttons that need an account (wishlist today). Signed in: shows `title` as a plain notice, as
 * before. Signed out: the same notice with a "Sign in" action that opens the dialog and hands focus
 * back to the button that was pressed.
 */
export function useSignInPrompt() {
  const { toast } = useSite();
  const { user } = useAuth();
  const { open } = useAuthModal();
  const { t } = useAuthUi();
  return useCallback(
    (title: string) => {
      const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      toast(user ? { title } : { title, action: { label: t.signIn, run: () => open("login", { returnTo }) } });
    },
    [toast, user, open, t.signIn],
  );
}
