import Icon from "@/components/ui/Icon";
import type { TicketStatus } from "@/lib/support/schemas";
import s from "./Support.module.css";

const ICON = { open: "clock", waiting_you: "alert", answered: "check", closed: "lock" } as const;

/** A ticket status as a coloured pill. The icon repeats what the colour says, so it never relies on colour alone. */
export default function StatusChip({ status, label }: { status: TicketStatus; label: string }) {
  return (
    <span className={`${s.badge} ${s[`badge_${status}`]}`}>
      <Icon name={ICON[status]} className="i-sm" />
      {label}
    </span>
  );
}
