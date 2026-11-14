import type { Dictionary } from "@/i18n/dictionaries";
import s from "./PaymentMarks.module.css";

/** Text marks for the active payment methods (from /v3/navigation). No official logos. */
export default function PaymentMarks({ methods, labels }: { methods: string[]; labels: Dictionary["payments"] }) {
  const name = (k: string) => (labels as Record<string, string>)[k] ?? k;
  return (
    <>
      {methods.flatMap((m) =>
        m === "card"
          ? [
              <span key="visa" className={`pm ${s.visa}`} role="img" aria-label="Visa">VISA</span>,
              <span key="mc" className={`pm ${s.mc}`} role="img" aria-label="Mastercard"><i /><i /></span>,
            ]
          : [<span key={m} className={`pm ${s[m] ?? ""}`}>{name(m)}</span>],
      )}
    </>
  );
}
