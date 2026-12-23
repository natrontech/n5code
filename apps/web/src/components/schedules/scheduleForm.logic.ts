import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";

export type IntervalUnit = "minutes" | "hours" | "days";

export const INTERVAL_UNIT_MINUTES: Record<IntervalUnit, number> = {
  minutes: 1,
  hours: 60,
  days: 1440,
};

export interface IntervalField {
  /** As typed, so a half-written number stays on screen. */
  readonly amount: string;
  readonly unit: IntervalUnit;
}

/** Natron: "360" minutes reads as 6 hours. */
export function intervalField(minutes: string): IntervalField {
  const total = Number(minutes);
  const unit = (["days", "hours"] as const).find(
    (it) => total > 0 && total % INTERVAL_UNIT_MINUTES[it] === 0,
  );
  return unit === undefined
    ? { amount: minutes, unit: "minutes" }
    : { amount: String(total / INTERVAL_UNIT_MINUTES[unit]), unit };
}

export const intervalMinutesOf = ({ amount, unit }: IntervalField): string =>
  amount.trim() === "" ? "" : String(Number(amount) * INTERVAL_UNIT_MINUTES[unit]);

const MORE_OPTIONS = [
  "threadMode",
  "sendMode",
  "workspaceMode",
  "baseRef",
  "startFromOrigin",
  "gateScript",
] as const satisfies ReadonlyArray<keyof DraftState>;

/** Whether the schedule sets something the form folds away. */
export const hasMoreOptions = (draft: DraftState, empty: DraftState): boolean =>
  MORE_OPTIONS.some((option) => draft[option] !== empty[option]);
