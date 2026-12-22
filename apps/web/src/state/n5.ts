import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { AuthAccessSnapshot, EnvironmentId, ScheduledTask } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { AsyncResult } from "effect/reactivity";

import { authEnvironment } from "./auth";
import { environmentAtomList, environmentIdsKey } from "./environmentAtomList";
import { useEnvironments } from "./environments";
import { serverEnvironment } from "./server";

// Natron: what the team pages and the sidebar counts read, shared so each stream opens once.

const scheduledTasksAtom = environmentAtomList("web-n5-scheduled-tasks", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

const accessAtom = environmentAtomList("web-n5-access", (environmentId) =>
  authEnvironment.accessChanges({ environmentId, input: null }),
);

export const WORKING: ReadonlySet<ThreadListStatus> = new Set(["preparing", "working"]);
export const NEEDS_PERSON: ReadonlySet<ThreadListStatus> = new Set([
  "approval",
  "input",
  "action",
  "request",
  "failed",
  "limited",
]);

export const threadKey = (environmentId: string, id: string) => `${environmentId}\n${id}`;

function useConnectedEnvironmentIds(): EnvironmentId[] {
  const { environments } = useEnvironments();
  return environments.flatMap((environment) =>
    environment.connection.phase === "connected" && environment.serverConfig !== null
      ? [environment.environmentId]
      : [],
  );
}

interface EnvironmentTasks {
  readonly environmentId: EnvironmentId;
  /** Null while loading or when this client may not read them. */
  readonly tasks: ReadonlyArray<ScheduledTask> | null;
}

/** Scheduled tasks of every connected environment. */
export function useScheduledTaskLists(): EnvironmentTasks[] {
  const ids = useConnectedEnvironmentIds();
  const results = useAtomValue(scheduledTasksAtom(environmentIdsKey(ids)));
  return ids.map((environmentId, index) => {
    const result = results[index];
    return {
      environmentId,
      tasks:
        result === undefined ? null : (AsyncResult.getOrElse(result, () => null)?.tasks ?? null),
    };
  });
}

interface EnvironmentAccess {
  readonly environmentId: EnvironmentId;
  readonly snapshot: AuthAccessSnapshot | null;
  readonly failed: boolean;
}

/** Who is paired with each connected environment. */
export function useAccessSnapshots(): EnvironmentAccess[] {
  const ids = useConnectedEnvironmentIds();
  const results = useAtomValue(accessAtom(environmentIdsKey(ids)));
  return ids.map((environmentId, index) => {
    const result = results[index];
    // The subscription yields stream events; its projection makes each one a full snapshot.
    const event = result === undefined ? null : AsyncResult.getOrElse(result, () => null);
    return {
      environmentId,
      snapshot: event?.type === "snapshot" ? event.payload : null,
      failed: result?._tag === "Failure",
    };
  });
}

/** This client's own label, as the first environment that paired it recorded it. */
export function useOwnLabel(): string | null {
  const access = useAccessSnapshots();
  for (const { snapshot } of access) {
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
    const label = snapshot?.clientSessions.find((session) => session.current)?.client.label;
    if (label) return label;
  }
  return null;
}

/**
 * The scheduled task behind each thread: the one a task keeps sending to, or the one that
 * started it (its client origin). Maps thread keys to task titles.
 */
export function useScheduleByThread(): ReadonlyMap<string, string> {
  const lists = useScheduledTaskLists();
  const byThread = new Map<string, string>();
  for (const { environmentId, tasks } of lists) {
    for (const task of tasks ?? []) {
      if (task.threadId !== null) byThread.set(threadKey(environmentId, task.threadId), task.title);
    }
  }
  return byThread;
}

/** The schedule a thread runs for, or null when a person runs it. */
export function threadSchedule(
  thread: EnvironmentThreadShell,
  byThread: ReadonlyMap<string, string>,
): string | null {
  return (
    byThread.get(threadKey(thread.environmentId, thread.id)) ??
    (scheduledTaskIdOfOrigin(thread.createdByClient) === null
      ? null
      : (thread.createdByClient?.label ?? null))
  );
}

interface ThreadCounts {
  readonly needsPerson: number;
  readonly working: number;
  readonly failed: number;
}

/** Live threads by what they need, for the sidebar's page counts. */
export function countThreads(threads: ReadonlyArray<EnvironmentThreadShell>): ThreadCounts {
  let needsPerson = 0;
  let working = 0;
  let failed = 0;
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const status = resolveThreadListStatus(thread);
    if (status === "failed") failed += 1;
    if (NEEDS_PERSON.has(status)) needsPerson += 1;
    else if (WORKING.has(status)) working += 1;
  }
  return { needsPerson, working, failed };
}
