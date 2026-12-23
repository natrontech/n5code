import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../../test-fixtures";
import { usageThisWeek } from "./boxUse";

it("counts a schedule's runs for whoever made it, and the rest as schedules", () => {
  const at = new Date().toISOString();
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
