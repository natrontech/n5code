import { describe, expect, it } from "@effect/vitest";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import * as DateTime from "effect/DateTime";

import type { ProjectionSettlementCandidate } from "./ProjectionStore.ts";
import { replacedScheduleRuns } from "./replacedScheduleRuns.ts";

const run = (
  id: string,
  minute: number,
  overrides: Partial<ProjectionSettlementCandidate> = {},
) => ({
  id: ThreadId.make(id),
  createdAt: DateTime.makeUnsafe(minute * 60_000),
  latestRunCompletedAt: DateTime.makeUnsafe(minute * 60_000 + 1),
  createdByClient: scheduleClientOrigin("nightly", "Nightly"),
  lineage: {
    rootThreadId: ThreadId.make(id),
    parentThreadId: null,
    relationshipToParent: null,
  },
  pullRequests: [],
  linkedPullRequest: null,
  ...overrides,
});

describe("replacedScheduleRuns", () => {
  it("keeps each schedule's last finished run", () => {
    const threads = [
      run("first", 1),
      run("last", 3),
      run("second", 2),
      // It has not run yet, so the last result still counts.
      run("starting", 4, { latestRunCompletedAt: null }),
      run("other schedule", 1, { createdByClient: scheduleClientOrigin("weekly", "Weekly") }),
      run("person", 1, { createdByClient: { sessionId: "laptop", label: "Person B" } }),
    ];
    expect([...replacedScheduleRuns(threads)].sort()).toEqual(["first", "second"]);
  });

  it("keeps an older run a person continued, or whose pull request may be open", () => {
    const pullRequest = { projectId: "project", repository: "org/repo", number: 1 };
    const threads = [
      run("continued", 1, { continuedByPerson: true }),
      run("pull request", 2, {
        branchPullRequest: pullRequest as ProjectionSettlementCandidate["branchPullRequest"],
      }),
      run("last", 3),
    ];
    expect(replacedScheduleRuns(threads).size).toBe(0);
  });
});
