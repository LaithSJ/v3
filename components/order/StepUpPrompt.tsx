"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import { OtpInput } from "@/components/auth/Fields";
import s from "@/components/auth/Auth.module.css";
import type { useCodeReveal } from "@/lib/order/useCodeReveal";
import type { Dictionary } from "@/i18n/dictionaries";

export type StepUpText = Dictionary["order"]["codes"]["stepUp"];
type Proof = ReturnType<typeof useCodeReveal>["proof"];

/**
 * "Confirm it's you" before the codes of an order are shown, for accounts that have an authenticator app and/or a passkey. The proof
 * is the API's (ten minutes on this sign-in); this only collects it: the 6-digit code (or a recovery code) and/or the passkey.
 */
export default function StepUpPrompt({ proof, t }: { proof: Proof; t: StepUpText }) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [mode, setMode] = useState<"code" | "recovery">("code");
  if (!proof.needed) return null;
  const hasTotp = proof.methods.includes("totp");
  const hasPasskey = proof.methods.includes("passkey");
  const error = proof.error === "passkey" ? t.passkeyFailed : proof.error ? t[proof.error] : null;
  const submit = (value = code) => {
    if (mode === "code" ? value.length === 6 : recovery.trim().length >= 8) void proof.code(mode === "code" ? { code: value } : { recoveryCode: recovery.trim() });
  };
  return (
    <div role="group" aria-labelledby="stepup-title" style={{ margin: "16px 0", padding: 16, border: "1px solid var(--line)", borderRadius: "var(--r)", background: "var(--soft)" }}>
      <b id="stepup-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><Icon name="shield" className="i-sm" />{t.title}</b>
      <p style={{ margin: "6px 0 0", color: "var(--muted)", fontSize: 14 }}>{t.body}</p>
      <div aria-live="polite">{error ? <p role="alert" style={{ margin: "10px 0 0", color: "#B42318", fontSize: 14 }}>{error}</p> : null}</div>
      {hasPasskey ? (
        <button type="button" className="btn btn-dark" style={{ marginTop: 12 }} onClick={() => void proof.passkey()} disabled={proof.busy}>
          <Icon name="key" className="i-sm" />{proof.busy ? t.passkeyBusy : t.usePasskey}
        </button>
      ) : null}
      {hasPasskey && hasTotp ? <p className={s.note}>{t.or}</p> : null}
      {hasTotp ? (
        <div>
          {mode === "code" ? (
            <OtpInput value={code} onChange={setCode} onComplete={submit} invalid={proof.error === "invalid"} t={{ verify: { title: t.codeLabel, digit: t.digit } }} disabled={proof.busy} />
          ) : (
            <form className={s.tfRecovery} onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <input aria-label={t.recoveryLabel} value={recovery} onChange={(e) => setRecovery(e.target.value)} placeholder="xxxxx-xxxxx" maxLength={20} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={proof.busy} />
            </form>
          )}
          <div className={s.tfActions}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => submit()} disabled={proof.busy}>{proof.busy ? t.busy : t.confirm}</button>
            <button type="button" className={s.link} onClick={() => { setMode(mode === "code" ? "recovery" : "code"); setCode(""); setRecovery(""); }}>{mode === "code" ? t.useRecovery : t.useApp}</button>
          </div>
        </div>
      ) : null}
      <div className={s.tfActions}><button type="button" className={s.link} onClick={proof.cancel}>{t.cancel}</button></div>
    </div>
  );
}
