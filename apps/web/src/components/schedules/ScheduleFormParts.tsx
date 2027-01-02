import { msg, T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";
import {
  INTERVAL_UNIT_MINUTES,
  intervalField,
  intervalMinutesOf,
  type IntervalField,
  type IntervalUnit,
} from "./scheduleForm.logic";

const UNIT_LABELS: Record<IntervalUnit, string> = {
  minutes: msg("minutes"),
  hours: msg("hours"),
  days: msg("days"),
};
const ONE_UNIT_LABELS: Record<IntervalUnit, string> = {
  minutes: msg("minute"),
  hours: msg("hour"),
  days: msg("day"),
};

/** Natron: "every 6 hours" instead of 360 minutes. The schedule keeps minutes. */
export function ScheduleInterval(props: {
  readonly id: string;
  readonly minutes: string;
  readonly onChange: (minutes: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [typed, setTyped] = useState(() => intervalField(props.minutes));
  // An example can set the minutes from outside; what was typed counts only while it says the same.
  const field = intervalMinutesOf(typed) === props.minutes ? typed : intervalField(props.minutes);
  const labels = field.amount === "1" ? ONE_UNIT_LABELS : UNIT_LABELS;
  const change = (patch: Partial<IntervalField>) => {
    const next = { ...field, ...patch };
    setTyped(next);
    props.onChange(intervalMinutesOf(next));
  };
  return (
    <>
      <Input
        type="number"
        id={props.id}
        nativeInput
        min={field.unit === "minutes" ? 1 : 0}
        step="any"
        className="w-20"
        value={field.amount}
        onChange={(event) => change({ amount: event.target.value })}
      />
      <Select
        value={field.unit}
        onValueChange={(unit) => {
          if (unit !== null) change({ unit });
        }}
      >
        <SelectTrigger size="sm" className="w-28" aria-label={gt`Unit`}>
          <SelectValue>{m(labels[field.unit])}</SelectValue>
        </SelectTrigger>
        <SelectPopup alignItemWithTrigger={false}>
          {(Object.keys(INTERVAL_UNIT_MINUTES) as IntervalUnit[]).map((unit) => (
            <SelectItem key={unit} value={unit}>
              {m(labels[unit])}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </>
  );
}

/** Natron: what most schedules leave as it is, folded to one line that says how it is set. */
export function ScheduleMoreOptions(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly summary: ReadonlyArray<string>;
  readonly children: ReactNode;
}) {
  const { open } = props;
  return (
    <Collapsible
      open={open}
      onOpenChange={props.onOpenChange}
      render={<div className="rounded-xl border border-border/60" />}
    >
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        }
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <span className="text-sm font-medium">
            <T>More options</T>
          </span>
          <span className="text-xs text-muted-foreground">
            {open ? null : props.summary.join(", ")}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className="space-y-5 px-3 pt-1.5 pb-3">{props.children}</div>
      </CollapsiblePanel>
    </Collapsible>
  );
}
