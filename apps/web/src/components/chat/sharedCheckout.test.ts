import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { otherInCheckout } from "./sharedCheckout";

const environmentId = EnvironmentId.make("box");
const projectId = ProjectId.make("project");
const thread = (label: string, patch: Partial<EnvironmentThreadShell> = {}) =>
  ({
    id: ThreadId.make(label),
    environmentId,
    projectId,
    worktreePath: null,
    createdByClient: { sessionId: label, label },
    runtime: { status: "running" },
    ...patch,
  }) as EnvironmentThreadShell;
const find = (...threads: EnvironmentThreadShell[]) =>
  otherInCheckout(
    threads,
    { environmentId, projectId },
    (it) => it.createdByClient?.label === "Person B",
  );

describe("otherInCheckout", () => {
  it("names someone else whose agent is in the middle of a turn there", () => {
    expect(find(thread("Person B"), thread("Person C"))).toBe("Person C");
  });

  it("leaves out own threads, finished ones, other projects and threads with a worktree", () => {
    expect(
      find(
        thread("Person B"),
        thread("Person C", { runtime: null }),
        thread("Person C", { projectId: ProjectId.make("other") }),
        thread("Person C", { worktreePath: "/worktrees/one" }),
        // Still getting its worktree.
        thread("Person C", {
          runtime: { status: "preparing" } as EnvironmentThreadShell["runtime"],
        }),
      ),
    ).toBeNull();
  });

  it("leaves out the thread someone is looking at", () => {
    const id = ThreadId.make("thread");
    expect(
      otherInCheckout([thread("Person C", { id })], { environmentId, projectId }, () => false, id),
    ).toBeNull();
  });
});
