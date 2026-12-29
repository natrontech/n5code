import type { ProjectGroup } from "@t3tools/client-runtime/state/project-grouping";
import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { resolveSidebarSweepKeys } from "../Sidebar.logic";
import { type ProjectFolds, projectSections, sweepRowsOnScreen } from "./projectSections";

const environmentId = EnvironmentId.make("box");
const row = (project: string, repository: string, number: number, host = "github.com") => ({
  environmentId,
  projectId: ProjectId.make(project),
  host,
  repository,
  number,
});
type Row = ReturnType<typeof row>;
const keyOf = (entry: Row) => `${entry.host}:${entry.repository}#${entry.number}`;

const group = (key: string, label = key) =>
  ({
    key,
    label,
    memberProjectRefs: [{ environmentId, projectId: ProjectId.make(key) }],
  }) as unknown as ProjectGroup;

const changed = (folds: Record<string, boolean> = {}): ProjectFolds => ({
  isOpen: (key, byDefault) => folds[key] ?? byDefault,
  setOpen: () => {},
});

const parts = [
  { key: "authored", entries: [row("web", "acme/web", 1)] },
  { key: "team", entries: [row("api", "acme/api", 2), row("web", "acme/web", 3)] },
  {
    key: "others",
    entries: [
      row("docs", "acme/docs", 4),
      row("web", "acme/web-assets", 5),
      row("api", "acme/api", 6),
      row("docs", "acme/docs", 7),
    ],
  },
];
const sectionsOf = (
  folds: ProjectFolds | null,
  options: Partial<Parameters<typeof projectSections<Row>>[0]> = {},
) =>
  projectSections<Row>({
    parts,
    groups: [group("docs"), group("api"), group("web")],
    folds,
    repositoryOf: (entry) => entry.repository,
    hasMore: () => false,
    ...options,
  });
const shape = (sections: ReturnType<typeof sectionsOf>) =>
  sections.map(({ name, count, entries }) => [name, count, entries.map(({ number }) => number)]);

describe("projectSections", () => {
  it("puts a person's projects first and folds away what isn't theirs", () => {
    const sections = sectionsOf(changed());
    expect(shape(sections)).toEqual([
      ["web", 3, [1, 3]],
      ["api", 2, [2]],
      ["docs", 2, []],
    ]);
    // Two repositories of one project share a section, whose rows then have to name theirs.
    expect(sections.map(({ repository }) => repository?.name ?? null)).toEqual([
      null,
      "acme/api",
      "acme/docs",
    ]);
  });

  it("keeps what a person opened or folded, and shows all a search finds", () => {
    expect(shape(sectionsOf(changed({ web: false, docs: true, "others api": true })))).toEqual([
      ["web", 3, []],
      ["api", 2, [2, 6]],
      ["docs", 2, [4, 7]],
    ]);
    expect(shape(sectionsOf(null, { scoreOf: ({ number }) => number }))).toEqual([
      ["docs", 2, [4, 7]],
      ["api", 2, [2, 6]],
      ["web", 3, [1, 3, 5]],
    ]);
  });

  it("opens a project that is alone, and tells unknown ones apart by host", () => {
    const others = (entries: ReadonlyArray<Row>) => ({ parts: [{ key: "others", entries }] });
    expect(shape(sectionsOf(changed(), others([row("docs", "acme/docs", 4)])))).toEqual([
      ["docs", 1, [4]],
    ]);
    expect(
      sectionsOf(
        changed(),
        others([row("gone", "acme/web", 1), row("gone", "acme/web", 2, "gitlab.com")]),
      ).map(({ key }) => key),
    ).toEqual(["github.com acme/web", "gitlab.com acme/web"]);
  });
});

describe("sweepRowsOnScreen", () => {
  // Letting go of a sweep closes every pull request in it.
  const swept = (folds: Record<string, boolean>, from: Row, to: Row) => {
    const listed = new Map(
      parts.flatMap((part) =>
        part.entries.map((entry) => [keyOf(entry), { entry, groupKey: part.key }] as const),
      ),
    );
    const rows = sweepRowsOnScreen(sectionsOf(changed(folds)), listed, keyOf);
    const origin = rows.get(keyOf(from));
    return resolveSidebarSweepKeys(
      [...rows.keys()],
      keyOf(from),
      keyOf(to),
      (key) => rows.get(key)?.groupKey === origin?.groupKey,
    );
  };
  const [own, team, others] = parts.map(({ entries }) => entries);

  it("never leaves the project, the person's part or the rows on screen", () => {
    const opened = { docs: true, "others web": true, "others api": true };
    const [web5, api6, docs7] = [others![1]!, others![2]!, others![3]!];
    expect(swept(opened, own![0]!, docs7)).toEqual([keyOf(own![0]!)]);
    expect(swept(opened, team![1]!, docs7)).toEqual([keyOf(team![1]!)]);
    expect(swept(opened, web5, docs7)).toEqual([keyOf(web5)]);
    expect(swept(opened, docs7, others![0]!)).toEqual([keyOf(others![0]!), keyOf(docs7)]);
    // A folded row is neither a start nor an end.
    expect(swept({}, team![0]!, api6)).toEqual([]);
    expect(swept({ web: false }, own![0]!, team![0]!)).toEqual([]);
  });
});
