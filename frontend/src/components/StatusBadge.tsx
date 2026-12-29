import {
  RiCalendarScheduleLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiForbidLine,
  RiPencilLine,
  RiQuestionLine,
  RiSendPlaneLine,
  RiStopCircleLine,
  RiTimeLine,
} from "@remixicon/react";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import type { CampaignStatus, DeadLetter, Recipient } from "../types/api";

type Status = CampaignStatus | Recipient["status"] | DeadLetter["status"];

const badges: Record<Status, [label: string, icon: typeof RiTimeLine, color: ChipColor]> = {
  DRAFT: ["Draft", RiPencilLine, "gray"],
  SCHEDULED: ["Scheduled", RiCalendarScheduleLine, "cyan"],
  QUEUED: ["Queued", RiTimeLine, "yellow"],
  PROCESSING: ["Sending", RiSendPlaneLine, "blue"],
  COMPLETED: ["Completed", RiCheckboxCircleLine, "lime"],
  FAILED: ["Failed", RiCloseCircleLine, "rose"],
  STOPPED: ["Stopped", RiStopCircleLine, "neutral"],
  UNKNOWN: ["Unknown", RiQuestionLine, "orange"],
  SUBSCRIBED: ["Subscribed", RiCheckboxCircleLine, "lime"],
  SUPPRESSED: ["Opted out", RiForbidLine, "neutral"],
};

/** Text and icon carry the meaning; color only supports it. */
export function StatusBadge({ status }: { status: Status }) {
  const [label, Icon, color] = badges[status];
  return (
    <Chip color={color} className="gap-1">
      <Icon aria-hidden className="size-4" />
      {label}
    </Chip>
  );
}
