import { Ban, CircleCheck, CircleHelp, CircleX, Clock, type LucideIcon, PencilLine, Send } from "lucide-react";
import type { CampaignStatus, DeadLetter, Recipient } from "../types/api";

type Status = CampaignStatus | Recipient["status"] | DeadLetter["status"];

const badges: Record<Status, [label: string, icon: LucideIcon, color: string]> = {
  DRAFT: ["Draft", PencilLine, "bg-slate-100 text-slate-800"],
  QUEUED: ["Queued", Clock, "bg-blue-50 text-blue-900"],
  PROCESSING: ["Sending", Send, "bg-blue-50 text-blue-900"],
  COMPLETED: ["Completed", CircleCheck, "bg-green-50 text-green-900"],
  FAILED: ["Failed", CircleX, "bg-red-50 text-red-900"],
  UNKNOWN: ["Unknown", CircleHelp, "bg-amber-50 text-amber-900"],
  SUBSCRIBED: ["Subscribed", CircleCheck, "bg-green-50 text-green-900"],
  SUPPRESSED: ["Opted out", Ban, "bg-slate-100 text-slate-800"],
};

/** Text and icon carry the meaning; color only supports it. */
export function StatusBadge({ status }: { status: Status }) {
  const [label, Icon, color] = badges[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
