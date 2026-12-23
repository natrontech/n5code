import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { expect, it, vi } from "vite-plus/test";

import { makeThreadFixture } from "../../test-fixtures";
import { usageThisWeek } from "./boxUse";

it("counts a schedule's runs for whoever made it, and the rest as schedules", () => {
  vi.setSystemTime("2026-06-20T12:00:00.000Z");
  const at = "2026-06-19T12:00:00.000Z";
  const thread = (createdByClient: { readonly sessionId: string; readonly label: string }) => ({
    ...makeThreadFixture(),
    createdAt: at,
    updatedAt: at,
    createdByClient,
  });
  const use = usageThisWeek(
    [
      thread({ sessionId: "laptop", label: "Person B" }),
      thread(scheduleClientOrigin("nightly", "Nightly")),
      thread(scheduleClientOrigin("nightly", "Nightly")),
      thread(scheduleClientOrigin("old", "Old")),
    ],
    ({ createdByClient }) => createdByClient?.label ?? "",
    ({ createdByClient }) => (createdByClient?.label === "Nightly" ? "Person B" : ""),
  );
  expect(
    use.map(({ name, schedules, total, scheduled }) => [name, schedules, total, scheduled]),
  ).toEqual([
    ["Person B", false, 3, 2],
    ["", true, 1, 1],
  ]);
});
