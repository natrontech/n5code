import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { visibleThreadPullRequests } from "@t3tools/shared/threadPullRequests";
import * as DateTime from "effect/DateTime";

import type { ProjectionSettlementCandidate } from "./ProjectionStore.ts";

/**
 * Natron: finished runs with a newer finished run of the same schedule. They leave the thread list,
 * which a schedule every 15 minutes would fill for everyone on the box. A run stays while its pull
 * request can still need someone, or once a person has written in it.
 */
export function replacedScheduleRuns(
  threads: ReadonlyArray<
    Pick<
      ProjectionSettlementCandidate,
      | "id"
      | "createdAt"
      | "createdByClient"
      | "continuedByPerson"
      | "lineage"
      | "latestRunCompletedAt"
      | "pullRequests"
      | "linkedPullRequest"
      | "branchPullRequest"
    >
  >,
): ReadonlySet<ThreadId> {
  const seen = new Set<string>();
  const replaced = new Set<ThreadId>();
  const newestFirst = threads
    .filter(
      (thread) => thread.latestRunCompletedAt !== null && thread.lineage.parentThreadId === null,
    )
    .sort(
      (left, right) =>
        DateTime.toEpochMillis(right.createdAt) - DateTime.toEpochMillis(left.createdAt),
    );
  for (const thread of newestFirst) {
    const taskId = scheduledTaskIdOfOrigin(thread.createdByClient);
    if (taskId === null) continue;
    const newest = !seen.has(taskId);
    seen.add(taskId);
    if (newest || thread.continuedByPerson === true) continue;
    // One without a synced state counts as open.
    if (thread.linkedPullRequest != null || thread.branchPullRequest != null) continue;
    const open = visibleThreadPullRequests(thread.pullRequests ?? []).some(
      ({ snapshot }) => snapshot === null || snapshot.state === "open",
    );
    if (!open) replaced.add(thread.id);
  }
  return replaced;
}
