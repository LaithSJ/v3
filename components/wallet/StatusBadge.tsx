import Icon from "@/components/ui/Icon";
import s from "./Fund.module.css";

/** A request status as a coloured pill. The icon repeats what the colour says, so it never relies on colour alone. */
export function StatusBadge({ status, label }: { status: "pending" | "approved" | "rejected"; label: string }) {
  const icon = status === "approved" ? "check" : status === "rejected" ? "x" : "clock";
  return (
    <span className={`${s.badge} ${s[`badge_${status}`]}`}>
      <Icon name={icon} className="i-sm" />
      {label}
    </span>
  );
}
