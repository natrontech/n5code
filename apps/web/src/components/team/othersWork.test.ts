import { AuthSessionId, EnvironmentId } from "@t3tools/contracts";
import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { expect, it } from "vite-plus/test";

import { otherOwners } from "./othersWork";

const environmentId = EnvironmentId.make("box");
const by = (sessionId: string, label: string) => ({
  environmentId,
  createdByClient: { sessionId, label },
});
const own = (shared: boolean) => () => ({
  sessionId: AuthSessionId.make("s1"),
  name: "Person A",
  shared,
});

it("names the colleagues whose work a delete removes, each once", () => {
  const work = [
    by("s1", "Person A"),
    by("s9", "Person A"),
    by("s3", "Person C"),
    by("s2", "Person B"),
    {
      environmentId,
      createdByClient: scheduleClientOrigin("t", "Nightly", by("s2", "Person B").createdByClient),
    },
    by("s4", "Chrome on macOS"),
    { environmentId },
  ];
  expect(otherOwners(work, own(true))).toEqual(["Person B", "Person C"]);
  expect(otherOwners(work, own(false))).toEqual([]);
});
