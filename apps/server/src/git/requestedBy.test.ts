import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { expect, it } from "vite-plus/test";

import { withRequester } from "./requestedBy.ts";

const person = { sessionId: "session-b", label: "Person B" };

it("ends a pull request's text with who asked, and in which thread", () => {
  expect(withRequester("Fixes the login.\n", person, "thread-1")).toBe(
    "Fixes the login.\n\nRequested by `Person B` in N5 thread `thread-1`.\n",
  );
  expect(withRequester("", person, undefined)).toBe("Requested by `Person B`.\n");
});

it("names the schedule and whose it is", () => {
  const origin = scheduleClientOrigin("task-1", "Nightly `@team`\nfix", person);
  expect(withRequester("Fixes it.", origin, "thread-1")).toBe(
    "Fixes it.\n\nRequested by `Person B` through the schedule `Nightly @team fix` in N5 thread `thread-1`.\n",
  );
});

it("adds nothing without a person's name, or when the text already has it", () => {
  const laptop = { sessionId: "session-a", label: "Chrome on macOS" };
  for (const origin of [undefined, laptop, scheduleClientOrigin("task-1", "Nightly", laptop)]) {
    expect(withRequester("Fixes it.", origin, "thread-1")).toBe("Fixes it.");
  }
  const named = "Fixes it.\n\n**Requested by:** Person B";
  expect(withRequester(named, person, "thread-1")).toBe(named);
  expect(withRequester("As requested by the API.", person, undefined)).toContain("`Person B`");
});
