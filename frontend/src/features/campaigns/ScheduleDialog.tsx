import { useState } from "react";
import { Button } from "../../components/Button";
import { toast } from "@/components/base/toast/toast";
import { DateTimeField } from "../../components/DateTimeField";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert } from "../../components/Feedback";
import { useApiMutation } from "../../hooks/useApiMutation";
import { fieldErrors } from "../../lib/errors";
import { campaignsApi } from "../../services/campaigns";
import type { Campaign } from "../../types/api";
import { plural } from "../../utils/format";

const tomorrowAtNine = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
};

export function ScheduleDialog({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const [start] = useState(tomorrowAtNine);
  const [date, setDate] = useState<Date | null>(start);
  const schedule = useApiMutation((sendAt: string) => campaignsApi.schedule(campaign.id, sendAt), () => {
    toast.success("Campaign scheduled");
    onClose();
  });
  const problem = date ? fieldErrors(schedule.error)[0]?.message : "Choose a date and time";
  return (
    <Dialog title="Schedule this campaign" onClose={onClose}>
      <p className="text-body-regular text-text-secondary">
        It goes to {plural(campaign.recipientCount, "recipient")}, except anyone who opted out. Until then you can
        cancel the schedule, but not change the campaign.
      </p>
      <DateTimeField
        dateLabel="Send on"
        timeLabel="Send at"
        defaultValue={start}
        hint={`Your time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}
        error={problem}
        onChange={(next) => {
          schedule.reset();
          setDate(next);
        }}
      />
      {schedule.error && !problem && <ErrorAlert error={schedule.error} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button busy={schedule.isPending} disabled={!!problem} onClick={() => date && schedule.mutate(date.toISOString())}>
          Schedule
        </Button>
      </div>
    </Dialog>
  );
}
