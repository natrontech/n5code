import { expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../test-fixtures";
import { countThreads } from "./n5";

it("counts a failure until its owner has seen it or someone settles the thread", () => {
  const failedAt = "2026-06-20T11:00:00.000Z";
  const base = makeThreadFixture();
  const failed = {
    ...base,
    runtime: { status: "failed" },
    latestRun: { status: "failed", completedAt: failedAt },
  } as typeof base;
  const none = { needsPerson: 0, working: 0, failed: 0 };

  expect(countThreads([failed])).toEqual({ ...none, needsPerson: 1, failed: 1 });
  expect(countThreads([{ ...failed, lastVisitedAt: "2026-06-20T12:00:00.000Z" }])).toEqual(none);
  expect(countThreads([{ ...failed, settledAt: failedAt }])).toEqual(none);
});
