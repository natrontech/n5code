import type { EnvironmentPullRequestEntry } from "@t3tools/client-runtime/pull-request-list-merge";
import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { IssueTrackerKind } from "@t3tools/contracts/issue";
import { SourceControlProviderKind } from "@t3tools/contracts/sourceControl";
import { describe, expect, it } from "vite-plus/test";

import { collectWorkOwners, groupByWorkOwner, issueOwner, pullRequestOwner } from "./workOwners";

type OwnedThread = Parameters<typeof collectWorkOwners>[0][number] & { readonly starter: string };

const link = (number: number, source: "created" | "agent") => ({
  host: "gitlab.com",
  repository: "natrontech/web",
  number,
  url: `https://gitlab.com/natrontech/web/-/merge_requests/${number}`,
  source,
  linkedAt: "2026-12-01T00:00:00Z",
  snapshot: null,
  stack: null,
});

const issue = {
  tracker: IssueTrackerKind.make("gitlab"),
  host: "gitlab.com",
  scope: "natrontech/web",
  key: "7",
};

const thread = (starter: string, fields: Partial<OwnedThread>): OwnedThread => ({
  starter,
  pullRequests: [],
  deletedAt: null,
  archivedAt: null,
  settledAt: null,
  ...fields,
});

const entry = (number: number, login = "natron-agent") =>
  ({
    environmentId: "box",
    provider: SourceControlProviderKind.make("gitlab"),
    host: "gitlab.com",
    projectId: "project-1",
    repository: "natrontech/web",
    number,
    title: `Change ${number}`,
    url: `https://gitlab.com/natrontech/web/-/merge_requests/${number}`,
    author: { login, name: null, avatarUrl: null },
    state: "open",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: `2026-12-0${number}T00:00:00Z`,
  }) as unknown as EnvironmentPullRequestEntry;

const owners = collectWorkOwners(
  [
    thread("ada", { pullRequests: [link(1, "created")] }),
    thread("bob", {
      pullRequests: [link(1, "agent"), link(2, "created")],
      issues: [
        {
          ...issue,
          projectId: ProjectId.make("project-1"),
          url: "https://gitlab.com/natrontech/web/-/issues/7",
          source: "agent",
          linkedAt: "2026-12-01T00:00:00Z",
          displayKey: "#7",
          title: "Fix it",
        },
      ],
    }),
  ],
  ({ starter }) => ({ label: starter, kind: starter === "ada" ? "me" : "person" }),
);

describe("work owners", () => {
  it("takes the starter of the thread that opened a merge request, not of one that watches it", () => {
    expect(pullRequestOwner(owners, entry(1))?.label).toBe("ada");
    expect(pullRequestOwner(owners, entry(2))?.label).toBe("bob");
    expect(pullRequestOwner(owners, entry(3))).toBeNull();
    expect(issueOwner(owners, issue)?.label).toBe("bob");
  });

  it("sorts the shared account's pull requests by who asked for them", () => {
    const groups = [
      { key: "authored" as const, label: "Authored", entries: [entry(1), entry(2), entry(3)] },
      { key: "others" as const, label: "Others", entries: [entry(4, "ada")] },
    ];
    const numbers = (boxName: string | null, involvement: "all" | "authored" = "all") =>
      groupByWorkOwner(groups, involvement, owners, boxName).map(({ key, entries }) => [
        key,
        entries.map(({ number }) => number),
      ]);

    // On a box, what agents opened for others is the team's; ada's login is hers.
    expect(numbers("ada")).toEqual([
      ["authored", [4, 1]],
      ["team", [3, 2]],
    ]);
    // With one's own account signed in, only a known other starter moves one.
    expect(numbers(null)).toEqual([
      ["authored", [3, 1]],
      ["team", [2]],
      ["others", [4]],
    ]);
    expect(numbers("ada", "authored")).toEqual([
      ["authored", [1]],
      ["others", [4]],
    ]);
  });
});
