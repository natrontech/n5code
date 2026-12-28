import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import type { UpkeepSchedule } from "@t3tools/contracts/upkeep";

import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";

export type UseTemplate = (template: Partial<DraftState>, environmentId?: EnvironmentId) => void;

/** Natron: what a box should have and nobody created yet, also when someone renamed theirs. */
export const missingSchedules = (
  suggested: ReadonlyArray<UpkeepSchedule>,
  tasks: ReadonlyArray<Pick<ScheduledTask, "title" | "prompt">>,
): ReadonlyArray<UpkeepSchedule> =>
  suggested.filter(
    ({ name, prompt }) =>
      !tasks.some((task) => task.title.trim() === name || task.prompt.trim() === prompt),
  );

export const suggestedDraft = (
  schedule: UpkeepSchedule,
  projectId: ProjectId,
): Partial<DraftState> => ({
  title: schedule.name,
  prompt: schedule.prompt,
  scheduleMode: "interval",
  intervalMinutes: String(schedule.everyMinutes),
  gateScript: schedule.gateScript ?? "",
  projectId,
});
