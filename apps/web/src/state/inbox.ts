import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { isShownUnderParent } from "@t3tools/client-runtime/state/threads";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { threadPullRequestKeyOf } from "@t3tools/client-runtime/thread-pull-requests";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { ThreadPullRequestLink } from "@t3tools/contracts/threadPullRequest";
import { concernsPerson, scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import * as Atom from "effect/reactivity/Atom";

import { useBoxTrouble } from "../components/boxes/boxTrouble";
import { useNowMinute } from "../hooks/useNowMinute";
import { alertScopeAtom, lookRequestForMe, NEEDS_PERSON, threadKey, WORKING } from "./n5";
import { mcpFailuresByEnvironmentAtom } from "./presentation";
import { providersByEnvironmentIgnoringCheckedAtAtom } from "./server";
import { environmentThreadShells } from "./threads";
import { upkeepFailuresAtom } from "./upkeep";

// Natron: what waits for this person, in one place. The rail's badges and its inbox read it.

/** A plan this full stops scheduled runs, so everyone on the box should know. */
const LIMIT_WARNING_PERCENT = 90;

export interface InboxThread {
  readonly thread: EnvironmentThreadShell;
  /** False when it only finished and nobody has looked yet. */
  readonly waiting: boolean;
  /** The colleague who asked this person to look, and what at. */
  readonly asked: { readonly by: string; readonly note?: string | undefined } | null;
}

export const isScheduled = (thread: EnvironmentThreadShell) =>
  scheduledTaskIdOfOrigin(thread.createdByClient) !== null;

const THREAD_FIELDS = ["environmentId", "id", "title", "updatedAt"] as const;

const sameThreads = (left: readonly InboxThread[], right: readonly InboxThread[]) =>
  left.length === right.length &&
  left.every(
    (entry, index) =>
      entry.waiting === right[index]?.waiting &&
      entry.asked?.by === right[index]?.asked?.by &&
      entry.asked?.note === right[index]?.asked?.note &&
      THREAD_FIELDS.every((field) => entry.thread[field] === right[index]?.thread[field]),
  );

/** For the person behind a thread, what a colleague settled or snoozed is still there. */
export const asOwnerLeftIt = (thread: EnvironmentThreadShell): EnvironmentThreadShell =>
  thread.createdByClient?.putAwayBy === undefined
    ? thread
    : { ...thread, settledAt: null, snoozedUntil: null };

/** Whether a thread waits for someone, has a result nobody opened, or neither. */
export function inboxState(
  thread: EnvironmentThreadShell,
  now: string,
): "waiting" | "finished" | null {
  // A snoozed thread is back once its time is up, or as soon as it asks something.
  if (thread.deletedAt !== null || thread.settledAt !== null || effectiveSnoozed(thread, { now })) {
    return null;
  }
  // The row's status: a failure someone has opened is no news.
  const status = resolveThreadListRowStatus(thread);
  if (NEEDS_PERSON.has(status)) return "waiting";
  return !WORKING.has(status) && hasUnseenCompletion(thread) ? "finished" : null;
}

/** Each schedule's last finished run. What ran before it is old news, opened or not. */
export function newestScheduleRuns(
  threads: readonly EnvironmentThreadShell[],
): ReadonlySet<EnvironmentThreadShell> {
  const newest = new Map<string, { at: string; thread: EnvironmentThreadShell }>();
  for (const thread of threads) {
    const taskId = scheduledTaskIdOfOrigin(thread.createdByClient);
    const at = thread.latestRun?.completedAt;
    if (taskId === null || !at) continue;
    const key = threadKey(thread.environmentId, taskId);
    if (at > (newest.get(key)?.at ?? "")) newest.set(key, { at, thread });
  }
  return new Set(Array.from(newest.values(), ({ thread }) => thread));
}

const activityOf = ({ thread }: InboxThread) => resolveThreadActivityTimestamp(thread) ?? "";

/** Newest first. */
const inboxThreadsAtom = Atom.family((now: string) =>
  Atom.make((get): readonly InboxThread[] => {
    const underParent = get(environmentThreadShells.delegatedUnderParentAtom);
    const threads = get(environmentThreadShells.visibleThreadShellsAtom);
    const newestRuns = newestScheduleRuns(threads);
    const inbox = threads.flatMap((thread): InboxThread[] => {
      const scope = get(alertScopeAtom(thread.environmentId));
      // Whatever state the thread is in, a colleague waits for this person.
      const asked = lookRequestForMe(thread, scope);
      if (asked !== null && thread.deletedAt === null) return [{ thread, waiting: true, asked }];
      const own = concernsPerson(thread.createdByClient, scope, true);
      const state = inboxState(own ? asOwnerLeftIt(thread) : thread, now);
      if (state === null) return [];
      const finished = state === "finished";
      const ref = { environmentId: thread.environmentId, threadId: thread.id };
      // The parent thread tells the person about its helpers.
      if (isShownUnderParent(ref, thread.lineage, underParent)) return [];
      const concerned =
        concernsPerson(thread.createdByClient, scope, finished) &&
        (!finished || !isScheduled(thread) || newestRuns.has(thread));
      return concerned ? [{ thread, waiting: !finished, asked: null }] : [];
    });
    return inbox.sort((left, right) => activityOf(right).localeCompare(activityOf(left)));
  }).pipe(Atom.withEquality(sameThreads), Atom.withLabel("web-n5-inbox-threads")),
);

/** "unchecked": the repository has no checks, so nothing vouches for the change yet. */
export type PersonsTurn = "merge" | "review" | "unchecked";

/** A pull request an agent opened that now waits for a person, and the thread it came from. */
export interface InboxPullRequest {
  readonly thread: EnvironmentThreadShell;
  readonly link: ThreadPullRequestLink;
  readonly turn: PersonsTurn;
}

/**
 * What a person can do with a pull request an agent opened. Null while it is the agent's turn: a
 * draft, checks that run or fail, conflicts, requested changes.
 */
export function personsTurn({ source, snapshot }: ThreadPullRequestLink): PersonsTurn | null {
  // A thread that only reviews or watches a pull request didn't ask for it.
  if (source !== "created" || snapshot?.state !== "open" || snapshot.isDraft) return null;
  if (snapshot.mergeability === "conflicting") return null;
  if (snapshot.reviewDecision === "changes-requested") return null;
  if (snapshot.checksState != null && snapshot.checksState !== "passing") return null;
  if (snapshot.reviewDecision === "review-required") return "review";
  return snapshot.checksState == null ? "unchecked" : "merge";
}

const updatedAt = ({ link }: InboxPullRequest) => link.snapshot?.updatedAt ?? link.linkedAt;

const samePullRequests = (
  left: readonly InboxPullRequest[],
  right: readonly InboxPullRequest[],
): boolean =>
  left.length === right.length &&
  left.every(({ thread, link }, index) => {
    const other = right[index];
    return thread.id === other?.thread.id && link === other.link;
  });

/** Newest first, each once, for the same people as a question in its thread. */
const inboxPullRequestsAtom = Atom.make((get): readonly InboxPullRequest[] => {
  const byKey = new Map<string, InboxPullRequest>();
  for (const thread of get(environmentThreadShells.visibleThreadShellsAtom)) {
    if (thread.deletedAt !== null || WORKING.has(resolveThreadListRowStatus(thread))) continue;
    const scope = get(alertScopeAtom(thread.environmentId));
    if (!concernsPerson(thread.createdByClient, scope, false)) continue;
    for (const link of thread.pullRequests) {
      const turn = personsTurn(link);
      if (turn !== null) byKey.set(threadPullRequestKeyOf(link), { thread, link, turn });
    }
  }
  return [...byKey.values()].sort((left, right) => updatedAt(right).localeCompare(updatedAt(left)));
}).pipe(Atom.withEquality(samePullRequests), Atom.withLabel("web-n5-inbox-pull-requests"));

const fullLimits = (provider: ServerProvider) =>
  (provider.usageLimits?.windows ?? []).filter(
    (window) => window.usedPercent >= LIMIT_WARNING_PERCENT,
  );

export function useInbox() {
  const threads = useAtomValue(inboxThreadsAtom(`${useNowMinute()}:00.000Z`));
  const pullRequests = useAtomValue(inboxPullRequestsAtom);
  const boxes = useBoxTrouble();
  const upkeep = useAtomValue(upkeepFailuresAtom);
  const connectors = useAtomValue(mcpFailuresByEnvironmentAtom).flatMap(
    ({ environmentId, label, failures }) =>
      failures.map((failure) => ({ environmentId, box: label, name: failure.name })),
  );
  const limits = [...useAtomValue(providersByEnvironmentIgnoringCheckedAtAtom)].flatMap(
    ([environmentId, providers]) =>
      providers.flatMap((provider) =>
        fullLimits(provider).map((window) => ({
          key: `${environmentId}\n${provider.instanceId}\n${window.id}`,
          name: `${provider.displayName ?? provider.driver}: ${window.label}`,
          usedPercent: window.usedPercent,
        })),
      ),
  );
  const waiting = threads.filter((entry) => entry.waiting);
  return {
    waiting,
    finished: threads.filter((entry) => !entry.waiting),
    /** Not counted as urgent: no agent stands still until someone merges. */
    pullRequests,
    boxes,
    upkeep,
    connectors,
    limits,
    /** Everything that needs a hand; a finished thread only wants a look. */
    urgent: waiting.length + boxes.length + upkeep.length + connectors.length + limits.length,
  };
}
