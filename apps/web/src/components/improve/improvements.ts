import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { repositoryGroupingKeyOf, type ThreadPullRequestLink } from "@t3tools/contracts";

import { isScheduled, personsTurn } from "~/state/inbox";
import { currentStatus, NEEDS_PERSON, WORKING } from "~/state/n5";
import type { ChangeGroup } from "./changes";

export const N5_REPOSITORY = "natrontech/n5code";

export const isN5Project = (project: EnvironmentProject) =>
  !project.archivedAt &&
  project.repositoryIdentity != null &&
  repositoryGroupingKeyOf(project.repositoryIdentity).toLowerCase() ===
    `github.com/${N5_REPOSITORY}`;

export interface Release {
  readonly version: string;
  /** When the commit it was built from landed: everything merged by then is in it. */
  readonly commitAt: string;
  readonly publishedAt: string;
  readonly groups: ReadonlyArray<ChangeGroup>;
}

/** The way of every change: someone works on it, it is a pull request, it is merged, it is out. */
export const STAGES = ["thread", "pull-request", "merged", "released"] as const;

export interface Improvement {
  readonly thread: EnvironmentThreadShell;
  readonly stage: (typeof STAGES)[number];
  /** The pull request the thread opened. */
  readonly link: ThreadPullRequestLink | null;
  readonly release: Release | null;
  /** An agent is on it now. */
  readonly working: boolean;
  /** Nothing goes on before a person does something. */
  readonly waiting: boolean;
  readonly at: string;
}

/** GitHub writes the time of a merge a few seconds after that of its commit. */
const MERGE_DELAY_MS = 30_000;
const KEEP_RELEASED_MS = 7 * 86_400_000;

function releaseOf(mergedAt: string, releases: ReadonlyArray<Release>): Release | null {
  const merged = Date.parse(mergedAt) - MERGE_DELAY_MS;
  // Newest first, so the last one that holds it is the one that brought it.
  return releases.findLast(({ commitAt }) => Date.parse(commitAt) >= merged) ?? null;
}

/** Where a thread in N5's own repository stands. Null when nothing came or comes of it. */
export function improvementOf(
  thread: EnvironmentThreadShell,
  releases: ReadonlyArray<Release>,
): Improvement | null {
  if (thread.deletedAt !== null) return null;
  const status = currentStatus(thread);
  const working = WORKING.has(status);
  const asks = NEEDS_PERSON.has(status);
  const own = thread.pullRequests.filter(
    ({ source, repository }) => source === "created" && repository.toLowerCase() === N5_REPOSITORY,
  );
  const link =
    own.find(({ snapshot }) => snapshot === null || snapshot.state === "open") ??
    own.findLast(({ snapshot }) => snapshot?.state === "merged") ??
    null;
  const base = { thread, link, release: null, working, waiting: asks };
  const activity = resolveThreadActivityTimestamp(thread) ?? "";
  if (link === null) {
    // A schedule's run that found nothing to do, or a thread somebody is done with.
    const over = !working && !asks && (isScheduled(thread) || thread.settledAt !== null);
    if (over || own.length > 0) return null;
    return { ...base, stage: "thread", waiting: !working, at: activity };
  }
  if (link.snapshot?.state !== "merged") {
    const waiting = asks || (!working && personsTurn(link) !== null);
    return { ...base, stage: "pull-request", waiting, at: link.snapshot?.updatedAt ?? activity };
  }
  const mergedAt = link.snapshot.mergedAt ?? link.snapshot.updatedAt ?? activity;
  const release = releaseOf(mergedAt, releases);
  return release === null
    ? { ...base, stage: "merged", waiting: false, at: mergedAt }
    : { ...base, stage: "released", waiting: false, release, at: release.publishedAt };
}

const rankOf = ({ stage, waiting }: Improvement) =>
  waiting ? 0 : stage === "released" ? 3 : stage === "merged" ? 2 : 1;

/** What waits for a person first, then what is on its way, then what came out this week. */
export function listImprovements(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  releases: ReadonlyArray<Release>,
  now: number,
): ReadonlyArray<Improvement> {
  return (
    threads
      .flatMap((thread) => improvementOf(thread, releases) ?? [])
      // The oldest release on the list also stands for all before it, so it says nothing.
      .filter(
        ({ release, at }) =>
          release === null ||
          (release !== releases.at(-1) && now - Date.parse(at) < KEEP_RELEASED_MS),
      )
      .toSorted((left, right) => rankOf(left) - rankOf(right) || right.at.localeCompare(left.at))
  );
}

/** `0.1.17-natron.393` as people say it. The rest is the T3 Code release it builds on. */
export const shortVersion = (version: string) => /natron\.\d+$/.exec(version)?.[0] ?? version;

/** A pull request's title without the `fix:` or `feat(web):` that is for the changelog. */
export function plainTitle(title: string) {
  const text = title.replace(/^[a-z]+(\([^)]*\))?!?:\s+/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What the agent gets: the rules are in the repository, where everyone can improve them too. */
export const improvePrompt = (text: string, app: string, box: string) =>
  `Follow natron/improve.md in this repository.\n\n${text}\n\nSeen in N5 ${app}, on a box that runs ${box}.`;
