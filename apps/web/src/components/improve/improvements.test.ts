import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { describe, expect, it } from "vite-plus/test";

import { listImprovements, plainTitle, type Release, shortVersion } from "./improvements";

const NOW = Date.parse("2026-12-24T12:00:00.000Z");

const release = (version: string, commitAt: string): Release => ({
  version,
  commitAt,
  publishedAt: commitAt,
  groups: [],
});
const RELEASES = [
  release("0.1.17-natron.393", "2026-12-24T10:18:20Z"),
  release("0.1.17-natron.389", "2026-12-24T09:11:43Z"),
  release("0.1.17-natron.96", "2026-12-10T09:00:00Z"),
];

const thread = (id: string, over: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "box",
    title: id,
    deletedAt: null,
    settledAt: null,
    snoozedUntil: null,
    createdByClient: { sessionId: "one", label: "Person B" },
    pullRequests: [],
    runtime: null,
    updatedAt: "2026-12-24T11:00:00.000Z",
    latestRun: null,
    ...over,
  }) as unknown as EnvironmentThreadShell;

const pullRequest = (snapshot: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  source: "created",
  host: "github.com",
  repository: "natrontech/n5code",
  number: 1,
  linkedAt: "2026-12-24T09:00:00Z",
  snapshot: { isDraft: false, updatedAt: "2026-12-24T09:30:00Z", ...snapshot },
  ...over,
});

const stages = (threads: ReadonlyArray<EnvironmentThreadShell>) =>
  listImprovements(threads, RELEASES, NOW).map(({ thread: { id }, stage, release: out }) =>
    out === null ? [id, stage] : [id, stage, out.version],
  );

describe("listImprovements", () => {
  it("follows a change to the release that brought it, seconds after the commit included", () => {
    expect(
      stages([
        thread("next", {
          pullRequests: [pullRequest({ state: "merged", mergedAt: "2026-12-24T11:00:00Z" })],
        }),
        thread("newest", {
          pullRequests: [pullRequest({ state: "merged", mergedAt: "2026-12-24T10:18:22Z" })],
        }),
        thread("before", {
          pullRequests: [pullRequest({ state: "merged", mergedAt: "2026-12-24T08:00:00Z" })],
        }),
        thread("long ago", {
          pullRequests: [pullRequest({ state: "merged", mergedAt: "2026-12-09T08:00:00Z" })],
        }),
      ]),
    ).toEqual([
      ["next", "merged"],
      ["newest", "released", "0.1.17-natron.393"],
      ["before", "released", "0.1.17-natron.389"],
    ]);
  });

  it("puts what waits for a person first and leaves out what nothing comes of", () => {
    expect(
      stages([
        thread("checks run", {
          pullRequests: [pullRequest({ state: "open", checksState: "pending" })],
        }),
        thread("ready", {
          pullRequests: [
            pullRequest({ state: "open", checksState: "passing", reviewDecision: null }),
          ],
        }),
        thread("closed", { pullRequests: [pullRequest({ state: "closed" })] }),
        thread("settled", {
          settledAt: "2026-12-24T11:00:00.000Z",
          latestRun: { status: "completed" },
        }),
        thread("nobody wrote in it"),
        thread("answered", { latestRun: { status: "completed" } }),
        thread("someone else's", {
          settledAt: "2026-12-24T11:00:00.000Z",
          pullRequests: [pullRequest({ state: "open" }, { source: "manual" })],
        }),
      ]),
    ).toEqual([
      ["answered", "thread"],
      ["ready", "pull-request"],
      ["checks run", "pull-request"],
    ]);
  });
});

it("says a version the short way", () => {
  expect(shortVersion("0.1.17-natron.393")).toBe("natron.393");
  expect(shortVersion("0.0.0-dev")).toBe("0.0.0-dev");
});

describe("plainTitle", () => {
  it("drops the changelog's prefix and nothing else", () => {
    expect(
      ["fix: the list stays", "feat(web)!: search", "Note: keep this", "N5 says: hello"].map(
        plainTitle,
      ),
    ).toEqual(["The list stays", "Search", "Note: keep this", "N5 says: hello"]);
  });
});
