import { Ban, CalendarClock, CircleCheck, CircleHelp, CircleStop, CircleX, Clock, type LucideIcon, PencilLine, Send } from "lucide-react";
import type { CampaignStatus, DeadLetter, Recipient } from "../types/api";

type Status = CampaignStatus | Recipient["status"] | DeadLetter["status"];

const badges: Record<Status, [label: string, icon: LucideIcon, color: string]> = {
  DRAFT: ["Draft", PencilLine, "text-ink-soft"],
  SCHEDULED: ["Scheduled", CalendarClock, "text-ink"],
  QUEUED: ["Queued", Clock, "text-ink"],
  PROCESSING: ["Sending", Send, "text-ink"],
  COMPLETED: ["Completed", CircleCheck, "text-green"],
  FAILED: ["Failed", CircleX, "text-seal"],
  STOPPED: ["Stopped", CircleStop, "text-ink-soft"],
  UNKNOWN: ["Unknown", CircleHelp, "text-amber-800"],
  SUBSCRIBED: ["Subscribed", CircleCheck, "text-green"],
  SUPPRESSED: ["Opted out", Ban, "text-ink-soft"],
};

/** Text and icon carry the meaning; color only supports it. */
export function StatusBadge({ status }: { status: Status }) {
  const [label, Icon, color] = badges[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${color}`}>
      <Icon aria-hidden className="size-4" />
      {label}
    </span>
  );
}
