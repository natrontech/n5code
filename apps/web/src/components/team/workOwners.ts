import {
  comparePullRequestsByRecency,
  type EnvironmentPullRequestEntry,
} from "@t3tools/client-runtime/pull-request-list-merge";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { threadPullRequestKeyOf } from "@t3tools/client-runtime/thread-pull-requests";
import { type IssueSummary, threadIssueKeyOf, type ThreadIssueKey } from "@t3tools/contracts/issue";
import type { PullRequestInvolvement } from "@t3tools/contracts/pullRequest";

import { GROUP_LABELS, type PullRequestGroup } from "../pullRequest/pullRequestList.logic";

// Natron: a box opens every pull request with one shared account, so the host's author says
// nothing about the person. The thread that opened it does.

/** Whose work something is: who started the thread behind it. */
export interface WorkOwner {
  readonly label: string;
  readonly kind: "me" | "person" | "schedule";
}

export interface WorkOwners {
  readonly pullRequests: ReadonlyMap<string, WorkOwner>;
  /** Open work only: a settled thread is no longer on its issue. */
  readonly issues: ReadonlyMap<string, WorkOwner>;
}

type OwnedThread = Pick<
  EnvironmentThreadShell,
  "pullRequests" | "issues" | "deletedAt" | "archivedAt" | "settledAt"
>;

/** Maps each pull request a thread opened, and each issue one is on, to that thread's starter. */
export function collectWorkOwners<Thread extends OwnedThread>(
  threads: ReadonlyArray<Thread>,
  ownerOf: (thread: Thread) => WorkOwner | null,
): WorkOwners {
  const pullRequests = new Map<string, WorkOwner>();
  const issues = new Map<string, WorkOwner>();
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const owner = ownerOf(thread);
    if (owner === null) continue;
    for (const link of thread.pullRequests) {
      // A thread that only reviews or watches a pull request didn't ask for it.
      if (link.source === "created") pullRequests.set(threadPullRequestKeyOf(link), owner);
    }
    if (thread.archivedAt !== null || thread.settledAt !== null) continue;
    for (const link of thread.issues ?? []) issues.set(threadIssueKeyOf(link), owner);
  }
  return { pullRequests, issues };
}

export const pullRequestOwner = (
  owners: WorkOwners,
  entry: Pick<EnvironmentPullRequestEntry, "host" | "repository" | "number" | "url">,
): WorkOwner | null => owners.pullRequests.get(threadPullRequestKeyOf(entry)) ?? null;

export const issueOwner = (owners: WorkOwners, issue: ThreadIssueKey): WorkOwner | null =>
  owners.issues.get(threadIssueKeyOf(issue)) ?? null;

/** Whether one of these logins, in lower case, opened the issue or is on it. */
export const concernsLogins = (
  issue: Pick<IssueSummary, "author" | "assignees">,
  logins: ReadonlySet<string>,
): boolean =>
  [issue.author, ...issue.assignees].some(
    (actor) => actor !== null && logins.has(actor.login.toLowerCase()),
  );

const sizeOf = (groups: ReadonlyArray<PullRequestGroup>, key: string) =>
  groups.find((group) => group.key === key)?.entries.length ?? 0;

/**
 * Sorts "Authored" by person rather than by the box's account: what this person asked for is
 * theirs, what a colleague or a schedule asked for is the team's. `boxName` is the name they paired
 * with, or null where the signed-in account is their own; then only a known starter moves an entry.
 */
export function groupByWorkOwner(
  groups: ReadonlyArray<PullRequestGroup<EnvironmentPullRequestEntry>>,
  involvement: PullRequestInvolvement,
  owners: WorkOwners,
  boxName: string | null,
): ReadonlyArray<PullRequestGroup<EnvironmentPullRequestEntry>> {
  const isMine = (entry: EnvironmentPullRequestEntry): boolean | undefined => {
    const owner = pullRequestOwner(owners, entry);
    if (owner !== null) return owner.kind === "me";
    if (boxName === null) return undefined;
    return entry.author?.login.toLowerCase() === boxName.toLowerCase();
  };
  // ponytail: the host answers "authored" for the box's account, so pull requests this person
  // opened by hand show under "All" only. Asking the host for their own login would find them.
  if (involvement === "authored") {
    return groups.map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => isMine(entry) !== false),
    }));
  }
  if (involvement !== "all") return groups;
  const authored: EnvironmentPullRequestEntry[] = [];
  const team: EnvironmentPullRequestEntry[] = [];
  const others: EnvironmentPullRequestEntry[] = [];
  for (const group of groups) {
    if (group.key === "reviewRequested") continue;
    for (const entry of group.entries) {
      const mine = isMine(entry) ?? group.key === "authored";
      const byAgents = group.key === "authored" || pullRequestOwner(owners, entry) !== null;
      (mine ? authored : byAgents ? team : others).push(entry);
    }
  }
  if (team.length === 0 && authored.length === sizeOf(groups, "authored")) return groups;
  const regrouped = (key: PullRequestGroup["key"], entries: EnvironmentPullRequestEntry[]) =>
    entries.length === 0
      ? []
      : [
          {
            key,
            label: GROUP_LABELS[key],
            entries: entries.toSorted(comparePullRequestsByRecency),
          },
        ];
  return [
    ...regrouped("authored", authored),
    ...groups.filter((group) => group.key === "reviewRequested"),
    ...regrouped("team", team),
    ...regrouped("others", others),
  ];
}
