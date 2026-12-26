import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";

/**
 * In the middle of a turn: an answer or an approval lets the agent go on writing. A thread still
 * "preparing" has no worktree yet, but is about to get one.
 */
const MID_TURN: ReadonlySet<ThreadListStatus> = new Set(["working", "approval", "input"]);

/** Natron: who else has an agent at work in the project's own folder, or null. */
export function otherInCheckout(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  project: ScopedProjectRef,
  isOwn: (thread: EnvironmentThreadShell) => boolean,
  except?: ThreadId,
): string | null {
  // ponytail: names one of them, which is enough to make someone pick a worktree.
  const thread = threads.find(
    (it) =>
      it.environmentId === project.environmentId &&
      it.projectId === project.projectId &&
      it.worktreePath === null &&
      it.createdByClient != null &&
      MID_TURN.has(resolveThreadListStatus(it)) &&
      it.id !== except &&
      !isOwn(it),
  );
  return thread?.createdByClient?.label ?? null;
}
