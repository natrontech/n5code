import { expect, it } from "vite-plus/test";

import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";

import { applyScheduleExample, offersScheduleExamples } from "./scheduleExamples.logic";

const EMPTY = {
  title: "",
  prompt: "",
  scheduleMode: "fixed",
  intervalMinutes: "15",
  timeOfDay: "09:00",
  weekdays: new Set([1]),
} as unknown as DraftState;
const nightly = { title: "Nightly", description: "Update.", draft: { timeOfDay: "02:00" } };
const watch = {
  title: "Watch",
  description: "Rerun.",
  draft: { scheduleMode: "interval", intervalMinutes: "360" },
} as const;
const examples = [nightly, watch];

it("switches between examples without leftovers, and keeps a typed name and prompt", () => {
  const second = applyScheduleExample(EMPTY, watch, examples, EMPTY);
  expect(second).toMatchObject({ title: "Watch", prompt: "Rerun.", scheduleMode: "interval" });
  expect(applyScheduleExample(second, nightly, examples, EMPTY)).toEqual({
    ...EMPTY,
    title: "Nightly",
    prompt: "Update.",
    timeOfDay: "02:00",
  });
  expect(applyScheduleExample({ ...EMPTY, title: "Mine" }, watch, examples, EMPTY).title).toBe(
    "Mine",
  );
  expect(offersScheduleExamples("", examples)).toBe(true);
  expect(offersScheduleExamples("Rerun.", examples)).toBe(true);
  expect(offersScheduleExamples("Rerun. And tell me.", examples)).toBe(false);
});
