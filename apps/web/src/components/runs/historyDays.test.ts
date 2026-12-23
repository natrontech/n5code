import { expect, it } from "vite-plus/test";

import { daysAgo, groupByDay } from "./historyDays";

it("groups runs by local day, also over the days the clock changes", () => {
  const at = (month: number, day: number, hour: number) =>
    new Date(2026, month, day, hour, 30).getTime();
  const runs = [at(9, 26, 0), at(9, 25, 23), at(9, 25, 1), at(9, 24, 12)].map((atMs) => ({ atMs }));
  const days = groupByDay(runs);
  expect(days.map((it) => it.runs.length)).toEqual([1, 2, 1]);
  expect(days.map((it) => daysAgo(it.day, at(9, 26, 22)))).toEqual([0, 1, 2]);
  expect(groupByDay([])).toEqual([]);
});
