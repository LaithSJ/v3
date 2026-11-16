import Icon from "@/components/ui/Icon";
import type { PayWidget } from "@/lib/checkout/schemas";
import s from "./Checkout.module.css";

export type FieldWidget = Extract<PayWidget, { type: "text" | "number" }>;
export const isField = (w: PayWidget): w is FieldWidget => w.type === "text" || w.type === "number";

/**
 * What a method's own form shows. The API starts every method's widgets with the order summary rows and a
 * separator (the page shows the summary itself, in the visitor's currency), so those are dropped; the
 * method's button is dropped too (the page has one pay button for every method).
 */
export function panelWidgets(widgets: PayWidget[]): PayWidget[] {
  const sep = widgets.findIndex((w) => w.type === "separator");
  const rest = sep > 0 && widgets.slice(0, sep).every((w) => w.type === "label") ? widgets.slice(sep + 1) : widgets;
  return rest.filter((w) => w.type !== "button");
}

/** Server-driven widgets of one payment method: label/value rows, text and number fields, notices. */
export default function MethodPanel({ widgets, fields, bad, onField }: { widgets: PayWidget[]; fields: Record<string, string>; bad: string[]; onField: (name: string, value: string) => void }) {
  if (!widgets.length) return null;
  return (
    <div className={s.panel}>
      {widgets.map((w, i) => {
        switch (w.type) {
          case "label":
            return <div key={i} className={`${s.row} ${w.isTotal ? s.rowTot : ""}`}><span>{w.label}</span><b>{w.value}</b></div>;
          case "separator":
            return <hr key={i} className={s.sep} />;
          case "info":
            return (
              <div key={i} className={s.info}>
                <Icon name="info" className="i-sm" />
                <div>{w.label ? <b>{w.label}</b> : null}{w.text ?? ""}</div>
              </div>
            );
          case "text":
          case "number":
            return (
              <label key={i} className={`${s.fld} ${bad.includes(w.name) ? s.bad : ""}`}>
                <span>{w.label}{w.required ? <em aria-hidden="true">*</em> : null}</span>
                <input
                  name={w.name}
                  type={w.type === "number" ? "number" : "text"}
                  inputMode={w.type === "number" ? "decimal" : undefined}
                  value={fields[w.name] ?? ""}
                  disabled={w.disabled}
                  required={w.required}
                  min={w.type === "number" ? (w.min ?? undefined) : undefined}
                  max={w.type === "number" ? (w.max ?? undefined) : undefined}
                  minLength={w.type === "text" ? (w.min ?? undefined) : undefined}
                  maxLength={w.type === "text" ? (w.max ?? undefined) : undefined}
                  onChange={(e) => onField(w.name, e.target.value)}
                />
              </label>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
