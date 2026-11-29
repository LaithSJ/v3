"use client";

import Link from "next/link";
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { routes } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { AuthView } from "./context";
import { passwordScore } from "@/lib/auth/client";
import type { Dictionary } from "@/i18n/dictionaries";
import s from "./Auth.module.css";

type T = Dictionary["auth"];

/**
 * A link to another auth screen. It keeps a real href (the standalone page, new tab, no-JS), but a plain
 * click switches the view in place, so the typed email survives and nothing navigates.
 */
export function ViewLink({ view, locale, next, go, className, children }: { view: AuthView; locale: Locale; next?: string; go: (v: AuthView) => void; className?: string; children: ReactNode }) {
  const href = view === "login" ? routes.login(locale, next) : view === "register" ? routes.register(locale, next) : routes.forgotPassword(locale);
  return (
    <Link
      href={href}
      className={className}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(view);
      }}
    >
      {children}
    </Link>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: ReactNode }) {
  return (
    <div className={`${s.alert} ${kind === "ok" ? s.alertOk : kind === "info" ? s.alertInfo : ""}`} role={kind === "error" ? "alert" : "status"}>
      <Icon name={kind === "ok" ? "check" : kind === "info" ? "info" : "alert"} className="i-sm" />
      <div>{children}</div>
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor, aside }: { label: string; hint?: string; error?: ReactNode; children: ReactNode; htmlFor: string; aside?: ReactNode }) {
  return (
    <div className={`${s.fld} ${error ? s.bad : ""}`}>
      <label htmlFor={htmlFor}><span>{label}</span>{aside}</label>
      {children}
      {error ? <small className={s.err} id={`${htmlFor}-err`}><Icon name="alert" className="i-sm" />{error}</small> : hint ? <small className={s.hint}>{hint}</small> : null}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const { invalid, ...rest } = props;
  return <input {...rest} aria-invalid={invalid || undefined} aria-describedby={invalid && rest.id ? `${rest.id}-err` : undefined} />;
}

/** Password input with a show/hide toggle and a Caps Lock warning; `meter` adds strength guidance (the server's rules decide). */
export function PasswordField({ id, label, value, onChange, t, error, autoComplete, placeholder, meter, aside, rejected }: { id: string; label: string; value: string; onChange: (v: string) => void; t: T; error?: ReactNode; autoComplete: "current-password" | "new-password"; placeholder: string; meter?: boolean; aside?: ReactNode; /** a password the server has just refused: the meter must not call it strong */ rejected?: string }) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const scored = passwordScore(value);
  const { rules } = scored;
  const score = rejected !== undefined && value === rejected ? Math.min(scored.score, 1) : scored.score;
  return (
    <Field label={label} htmlFor={id} error={error} aside={aside}>
      <div className={s.pw}>
        <input
          id={id}
          name={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
          onBlur={() => setCaps(false)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          maxLength={200}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        <button type="button" className={s.eye} onClick={() => setShow((v) => !v)} aria-label={show ? t.hidePassword : t.showPassword} aria-pressed={show}>
          <Icon name={show ? "eye-off" : "eye"} className="i-sm" />
        </button>
      </div>
      {caps ? <small className={s.caps}><Icon name="alert" className="i-sm" />{t.capsOn}</small> : null}
      {meter ? (
        <>
          <div className={`${s.meter} ${s[`s${score}`] ?? ""}`} aria-live="polite">
            <div className={s.bars}><i /><i /><i /><i /></div>
            <b>{value ? t.strength[score] : ""}</b>
          </div>
          <ul className={s.rules}>
            {(["len", "case", "num", "sym"] as const).map((k) => (
              <li key={k} className={rules[k] ? s.ruleOk : ""}><Icon name="check" className="i-sm" />{t.rules[k]}</li>
            ))}
          </ul>
        </>
      ) : null}
    </Field>
  );
}

/** Six single-digit boxes: typing moves on, backspace goes back, a pasted code fills them all. */
export function OtpInput({ value, onChange, onComplete, invalid, t, disabled }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; invalid?: boolean; t: { verify: { title: string; digit: string } }; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const group = useId();
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const set = (next: string) => {
    onChange(next);
    if (next.length === 6) onComplete?.(next);
  };
  const type = (i: number, raw: string) => {
    const d = raw.replace(/\D/g, "").slice(-1);
    const arr = [...digits];
    arr[i] = d;
    set(arr.join("").slice(0, 6));
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const key = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      refs.current[i - 1]?.focus();
      const arr = [...digits];
      arr[i - 1] = "";
      set(arr.join(""));
      e.preventDefault();
    }
    if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
  };
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!text) return;
    e.preventDefault();
    set(text);
    refs.current[Math.min(text.length, 5)]?.focus();
  };
  return (
    <div className={`${s.otp} ${invalid ? s.otpBad : ""}`} role="group" aria-label={t.verify.title}>
      {digits.map((d, i) => (
        <input
          key={`${group}-${i}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          onChange={(e) => type(i, e.target.value)}
          onKeyDown={(e) => key(i, e)}
          onPaste={paste}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={2}
          aria-label={t.verify.digit.replace("{n}", String(i + 1))}
          aria-invalid={invalid || undefined}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
