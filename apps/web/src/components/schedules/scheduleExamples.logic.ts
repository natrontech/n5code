import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";

export interface ScheduleExample {
  readonly title: string;
  /** Doubles as the prompt. */
  readonly description: string;
  readonly draft: Partial<DraftState>;
}

/** Natron: a prompt the person wrote is never replaced, so the examples leave with its first letter. */
export const offersScheduleExamples = (
  prompt: string,
  examples: ReadonlyArray<ScheduleExample>,
): boolean => prompt.trim() === "" || examples.some(({ description }) => description === prompt);

/** Natron: fills the form from an example, also after another one. A name the person typed stays. */
export function applyScheduleExample(
  current: DraftState,
  example: ScheduleExample,
  examples: ReadonlyArray<ScheduleExample>,
  empty: DraftState,
): DraftState {
  const named =
    current.title.trim() !== "" && !examples.some(({ title }) => title === current.title);
  return {
    ...current,
    scheduleMode: empty.scheduleMode,
    intervalMinutes: empty.intervalMinutes,
    timeOfDay: empty.timeOfDay,
    weekdays: empty.weekdays,
    ...example.draft,
    title: named ? current.title : example.title,
    prompt: example.description,
  };
}
