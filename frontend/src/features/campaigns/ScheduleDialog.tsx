import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { useApiMutation } from "../../hooks/useApiMutation";
import { fieldErrors } from "../../lib/errors";
import { campaignsApi } from "../../services/campaigns";
import type { Campaign } from "../../types/api";
import { plural, toLocalInput } from "../../utils/format";

const tomorrowAtNine = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
};

export function ScheduleDialog({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const [value, setValue] = useState(() => toLocalInput(tomorrowAtNine()));
  const schedule = useApiMutation((sendAt: string) => campaignsApi.schedule(campaign.id, sendAt), onClose);
  // The browser reads the value in the user's own time zone.
  const date = new Date(value);
  const problem = Number.isNaN(date.getTime()) ? "Choose a date and time" : fieldErrors(schedule.error)[0]?.message;
  return (
    <Dialog title="Schedule this campaign" onClose={onClose}>
      <p className="text-body-regular text-text-secondary">
        It goes to {plural(campaign.recipientCount, "recipient")}, except anyone who opted out. Until then you can
        cancel the schedule, but not change the campaign.
      </p>
      <Field
        label="Send at"
        type="datetime-local"
        value={value}
        min={toLocalInput(new Date())}
        hint={`Your time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}
        error={problem}
        onChange={(event) => {
          schedule.reset();
          setValue(event.target.value);
        }}
      />
      {schedule.error && !problem && <ErrorAlert error={schedule.error} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button busy={schedule.isPending} disabled={!!problem} onClick={() => schedule.mutate(date.toISOString())}>
          Schedule
        </Button>
      </div>
    </Dialog>
  );
}
