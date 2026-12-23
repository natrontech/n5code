import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface PersonUse {
  readonly name: string;
  /** Schedules nobody with a name made, together in one row. */
  readonly schedules: boolean;
  readonly total: number;
  /** How many of them this person's schedules started. */
  readonly scheduled: number;
  readonly byBox: ReadonlyMap<string, number>;
}

/** Threads active in the last seven days by who started them, or made the schedule that did. */
export function usageThisWeek(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  starterName: (thread: EnvironmentThreadShell) => string,
  scheduleMaker: (thread: EnvironmentThreadShell) => string,
): PersonUse[] {
  const since = Date.now() - WEEK_MS;
  const byPerson = new Map<string, PersonUse>();
  for (const thread of threads) {
    const at = resolveThreadActivityTimestamp(thread);
    if (thread.deletedAt !== null || at === null || Date.parse(at) < since) continue;
    const origin = thread.createdByClient;
    if (!origin) continue;
    const scheduled = scheduledTaskIdOfOrigin(origin) !== null;
    const name = scheduled ? scheduleMaker(thread) : starterName(thread);
    const schedules = scheduled && name === "";
    const key = schedules ? "schedules" : `person:${name}`;
    const use = byPerson.get(key);
    const byBox = new Map(use?.byBox);
    byBox.set(thread.environmentId, (byBox.get(thread.environmentId) ?? 0) + 1);
    byPerson.set(key, {
      name,
      schedules,
      total: (use?.total ?? 0) + 1,
      scheduled: (use?.scheduled ?? 0) + (scheduled ? 1 : 0),
      byBox,
    });
  }
  return [...byPerson.values()].sort((left, right) => right.total - left.total);
}
