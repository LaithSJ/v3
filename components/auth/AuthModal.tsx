"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import Icon from "@/components/ui/Icon";
import AuthArt from "./AuthArt";
import AuthFlow from "./AuthFlow";
import { useAuthUi, type AuthView } from "./context";
import s from "./Auth.module.css";

/**
 * Sign in / create account / reset password in a native <dialog> opened with showModal(): the browser
 * traps focus, makes the rest of the page inert and draws the backdrop. One instance per opening
 * (`key` in the provider), so closing drops every field, password and half-finished step.
 */
export default function AuthModal({ view: initial, opener, onClose, onDone }: { view: AuthView; opener: HTMLElement | null; onClose: () => void; onDone: () => void }) {
  const { t } = useAuthUi();
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const downOnBackdrop = useRef(false);
  const [view, setView] = useState<AuthView>(initial);
  const [shown, setShown] = useState(false);
  const [guard, setGuard] = useState(false); // an account was created and its code is still unverified
  const [confirming, setConfirming] = useState(false);

  // open modally, lock page scroll without moving the layout, hand focus back on the way out
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    const root = document.documentElement;
    const before = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter };
    root.style.scrollbarGutter = "stable"; // keeps the scrollbar's width reserved once overflow is hidden
    root.style.overflow = "hidden";
    setShown(true); // the screens mount only now: an autofocus in a closed dialog would do nothing
    return () => {
      root.style.overflow = before.overflow;
      root.style.scrollbarGutter = before.gutter;
      el.close();
      // the opener may sit inside a drawer that has just closed: fall back to the page's main region
      const usable = opener && opener.isConnected && !opener.closest("aside,[inert]");
      window.setTimeout(() => {
        if (el.isConnected && el.open) return; // re-opened straight away (React strict-mode double run)
        (usable ? opener : document.getElementById("main"))?.focus();
      }, 0);
    };
  }, [opener]);

  const requestClose = useCallback(() => {
    if (guard) setConfirming(true);
    else onClose();
  }, [guard, onClose]);

  useEffect(() => {
    if (confirming) keep.current?.focus();
  }, [confirming]);

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Escape") return;
    e.preventDefault(); // also stops the browser's own close, which could skip the warning
    if (confirming) setConfirming(false);
    else requestClose();
  };

  const go = useCallback((v: AuthView) => setView(v), []);
  const label = t[view].title;

  return (
    <dialog
      ref={dialog}
      className={s.dlg}
      data-clarity-mask="True"
      aria-label={label}
      aria-modal="true"
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        if (confirming) setConfirming(false);
        else requestClose();
      }}
      onMouseDown={(e: MouseEvent<HTMLDialogElement>) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e: MouseEvent<HTMLDialogElement>) => {
        // a click on the dialog element itself (the card fills it) is a click on the backdrop; a drag that ends there is not
        if (e.target === e.currentTarget && downOnBackdrop.current) (confirming ? () => setConfirming(false) : requestClose)();
      }}
    >
      <div className={s.card}>
        <AuthArt view={view} t={t} compact />
        <div className={s.col}>
          <button type="button" className={s.close} aria-label={t.modal.close} onClick={requestClose}>
            <Icon name="x" />
          </button>
          <div className={s.box}>
            {shown ? <AuthFlow view={view} go={go} onDone={onDone} onGuard={setGuard} /> : null}
          </div>
        </div>
        {confirming ? (
          <div className={s.leave} role="alertdialog" aria-labelledby="auth-leave-title" aria-describedby="auth-leave-body">
            <div>
              <span className={s.ic}><Icon name="alert" /></span>
              <h2 id="auth-leave-title">{t.modal.leaveTitle}</h2>
              <p id="auth-leave-body" className={s.sub}>{t.modal.leaveBody}</p>
              <button type="button" ref={keep} className={`btn btn-primary ${s.submit}`} onClick={() => setConfirming(false)}>{t.modal.leaveStay}</button>
              <button type="button" className={`btn btn-ghost ${s.submit} ${s.leaveBtn}`} onClick={onClose}>{t.modal.leaveClose}</button>
            </div>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
