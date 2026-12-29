import type { ProjectGroup } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";

// Natron: a box holds many projects, so its lists are read project by project.

export interface SectionRow {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly host: string;
}

/** What this person opened or folded. Without a word from them, the default counts. */
export interface ProjectFolds {
  readonly isOpen: (key: string, byDefault: boolean) => boolean;
  readonly setOpen: (key: string, open: boolean) => void;
}

export interface ProjectSection<Row> {
  readonly key: string;
  /** Null for a row whose project this app doesn't know. */
  readonly group: ProjectGroup | null;
  readonly name: string;
  /** The one repository all its rows come from, with a row of it, or null where there are several. */
  readonly repository: { readonly name: string; readonly sample: Row } | null;
  readonly count: number;
  /** The host has more than the page has loaded. */
  readonly more: boolean;
  /** Whether it holds anything of this person or their team. */
  readonly concerns: boolean;
  readonly open: boolean;
  /** Its own "Others" line, or null where nothing folds behind one. */
  readonly others: {
    readonly key: string;
    readonly count: number;
    readonly open: boolean;
  } | null;
  /** The rows on screen, with those behind "Others" last. */
  readonly entries: ReadonlyArray<Row>;
}

const OWN = 0;
const TEAM = 1;
const OTHERS = 2;

/**
 * Splits a list by project. `parts` are its rows in the page's order: the part "others" folds away,
 * "team" is a colleague's, and any other is this person's. `folds` is null while a search or filter
 * narrows the list, so everything it finds shows. The order of the sections says whose work they
 * hold and never how recent it is, or they would jump with every refresh.
 */
export function projectSections<Row extends SectionRow>({
  parts,
  groups,
  folds,
  repositoryOf,
  hasMore,
  scoreOf = () => 0,
}: {
  parts: ReadonlyArray<{ readonly key: string; readonly entries: ReadonlyArray<Row> }>;
  groups: ReadonlyArray<ProjectGroup>;
  folds: ProjectFolds | null;
  repositoryOf: (row: Row) => string;
  hasMore: (row: Row) => boolean;
  /** How well a row answers a search: the project with the best one comes first. */
  scoreOf?: (row: Row) => number;
}): ReadonlyArray<ProjectSection<Row>> {
  const groupByProject = new Map(
    groups.flatMap((group) =>
      group.memberProjectRefs.map(
        (ref) => [`${ref.environmentId}:${ref.projectId}`, group] as const,
      ),
    ),
  );
  const found = new Map<
    string,
    {
      group: ProjectGroup | null;
      name: string;
      repositories: Map<string, { name: string; sample: Row }>;
      more: boolean;
      rank: number;
      score: number;
      own: Row[];
      others: Row[];
    }
  >();
  for (const part of parts) {
    const rank = part.key === "others" ? OTHERS : part.key === "team" ? TEAM : OWN;
    for (const row of part.entries) {
      const repository = repositoryOf(row);
      const repositoryKey = `${row.host} ${repository}`.toLowerCase();
      const group = groupByProject.get(`${row.environmentId}:${row.projectId}`) ?? null;
      const key = group?.key ?? repositoryKey;
      let section = found.get(key);
      if (section === undefined) {
        section = {
          group,
          name: group?.label ?? repository,
          repositories: new Map(),
          more: false,
          rank,
          score: 0,
          own: [],
          others: [],
        };
        found.set(key, section);
      }
      if (!section.repositories.has(repositoryKey))
        section.repositories.set(repositoryKey, { name: repository, sample: row });
      section.more ||= hasMore(row);
      section.rank = Math.min(section.rank, rank);
      section.score = Math.max(section.score, scoreOf(row));
      (rank === OTHERS ? section.others : section.own).push(row);
    }
  }
  return [...found]
    .sort(
      ([leftKey, left], [rightKey, right]) =>
        right.score - left.score ||
        left.rank - right.rank ||
        left.name.localeCompare(right.name) ||
        leftKey.localeCompare(rightKey),
    )
    .map(([key, section]) => {
      const concerns = section.rank !== OTHERS;
      const open = folds === null || folds.isOpen(key, concerns || found.size === 1);
      const othersKey = `others ${key}`;
      const others =
        folds !== null && concerns && section.others.length > 0
          ? {
              key: othersKey,
              count: section.others.length,
              open: folds.isOpen(othersKey, false),
            }
          : null;
      return {
        key,
        group: section.group,
        name: section.name,
        repository: section.repositories.size === 1 ? [...section.repositories.values()][0]! : null,
        count: section.own.length + section.others.length,
        more: section.more,
        concerns,
        open,
        others,
        entries: !open
          ? []
          : others?.open === false
            ? section.own
            : [...section.own, ...section.others],
      };
    });
}

/**
 * The rows a drag across the list may reach, in the order on screen. Each names its project next to
 * its part, so a drag never leaves either one or touches a row that is folded away.
 */
export function sweepRowsOnScreen<Row, Swept extends { readonly groupKey: string }>(
  sections: ReadonlyArray<Pick<ProjectSection<Row>, "key" | "entries">>,
  rows: ReadonlyMap<string, Swept>,
  keyOf: (row: Row) => string,
): ReadonlyMap<string, Swept> {
  return new Map(
    sections.flatMap((section) =>
      section.entries.flatMap((entry) => {
        const key = keyOf(entry);
        const row = rows.get(key);
        return row === undefined
          ? []
          : [[key, { ...row, groupKey: `${row.groupKey} ${section.key}` }] as const];
      }),
    ),
  );
}
