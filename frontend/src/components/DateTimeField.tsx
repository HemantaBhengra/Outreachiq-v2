import { type CalendarDate, getLocalTimeZone, Time, toCalendarDateTime, today } from "@internationalized/date";
import { RiCalendarLine } from "@remixicon/react";
import { useId, useRef, useState } from "react";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Label } from "@/components/base/input/label";
import { TimeField } from "@/components/base/time-field/time-field";
import { FieldNote, fieldShell } from "./Field";

interface DateTimeFieldProps {
  dateLabel: string;
  timeLabel: string;
  /** Where it starts. It keeps its own value afterwards. */
  defaultValue: Date;
  /** Null while a part of the time is empty. */
  onChange: (value: Date | null) => void;
  error?: string;
  hint?: string;
}

/** A day from today on and a time, both in the user's own time zone. */
export function DateTimeField({ dateLabel, timeLabel, defaultValue, onChange, error, hint }: DateTimeFieldProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const zone = getLocalTimeZone();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() =>
    today(zone).set({ year: defaultValue.getFullYear(), month: defaultValue.getMonth() + 1, day: defaultValue.getDate() })
  );
  const [time, setTime] = useState<Time | null>(() => new Time(defaultValue.getHours(), defaultValue.getMinutes()));
  const change = (nextDate: CalendarDate, nextTime: Time | null) => {
    setDate(nextDate);
    setTime(nextTime);
    onChange(nextTime && toCalendarDateTime(nextDate, nextTime).toDate(zone));
  };
  const note = error || hint ? `${id}-note` : undefined;
  return (
    <div className="space-y-1">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label id={`${id}-label`} htmlFor={`${id}-date`}>
            {dateLabel}
          </Label>
          <button
            ref={trigger}
            id={`${id}-date`}
            type="button"
            aria-labelledby={`${id}-label ${id}-date`}
            aria-describedby={note}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-2lg bg-background-primary-default px-2 text-body-regular text-text-primary ring-1 ring-field outline-none ring-inset hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <RiCalendarLine aria-hidden className="size-5 shrink-0 text-text-secondary" />
            {date.toDate(zone).toLocaleDateString(undefined, { dateStyle: "medium" })}
          </button>
          <DatePicker
            aria-label={dateLabel}
            triggerRef={trigger}
            isOpen={open}
            onOpenChange={setOpen}
            value={date}
            minValue={today(zone)}
            onChange={(next) => next && change(next, time)}
          />
        </div>
        <TimeField
          label={timeLabel}
          aria-describedby={note}
          isInvalid={!!error}
          value={time}
          onChange={(next) => change(date, next)}
          fieldClassName={fieldShell(!!error)}
        />
      </div>
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}
