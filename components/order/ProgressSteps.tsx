import Icon, { type IconName } from "@/components/ui/Icon";
import s from "./Order.module.css";

export type Step = { icon: IconName; label: string; time?: string | null };

/**
 * The order's four-step progress strip, shared by the order page and the "My orders" panel. `step` is the index of the current
 * step (steps before it are done; 4 = all done). `stopped` marks the step an order ended at (failed or refunded): the strip stops
 * there and the later steps stay grey. `variant="bar"` is the compact form used inside the panel.
 */
export default function ProgressSteps({ steps, step, stopped, label, variant = "page" }: { steps: Step[]; step: number; stopped?: number | null; label: string; variant?: "page" | "bar" }) {
  const stop = typeof stopped === "number" ? stopped : null;
  return (
    <ol className={`${s.steps} ${variant === "bar" ? s.stepsBar : ""}`} aria-label={label}>
      {steps.map((st, i) => {
        const done = stop !== null ? i < stop : i < step;
        const cur = stop === null && i === step;
        const halted = stop === i;
        const cls = halted ? s.stepStop : done ? s.stepDone : cur ? s.stepCur : "";
        return (
          <li key={st.label} className={`${cls} ${i === steps.length - 1 && step === steps.length && stop === null ? s.stepLast : ""}`} aria-current={cur ? "step" : undefined}>
            <span className={s.stIc}>{halted ? <Icon name="alert" className="i-sm" /> : done ? <Icon name={st.icon} className="i-sm" /> : i + 1}</span>
            <div><b>{st.label}</b>{done && st.time ? <small>{st.time}</small> : null}</div>
          </li>
        );
      })}
    </ol>
  );
}
