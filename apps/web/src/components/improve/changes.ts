import type { DesktopUpdateReleaseNote } from "@t3tools/contracts/ipc";

/** One entry of N5's changelog: a bold title, then what people can do now. */
export interface Change {
  readonly title: string;
  readonly text: string;
}

export interface ChangeGroup {
  readonly heading: string;
  readonly changes: ReadonlyArray<Change>;
}

/** The title stands on a line of its own, so it needs no period. */
function readChange(item: string): Change {
  const [, title, text] = /^\*\*([^*]+)\*\*\s*(.*)$/.exec(item) ?? [];
  return title === undefined
    ? { title: item, text: "" }
    : { title: title.replace(/\.$/, ""), text: text ?? "" };
}

/**
 * Everything the notes of several releases say, under one "New" and one "Fixed": who skipped three
 * updates wants to know what is different, not in which version it came.
 */
export function groupChanges(
  notes: ReadonlyArray<Pick<DesktopUpdateReleaseNote, "items" | "sections">>,
): ReadonlyArray<ChangeGroup> {
  const groups = new Map<string, Change[]>();
  for (const { items, sections = [] } of notes) {
    items.forEach((item, index) => {
      const heading = sections.findLast(({ start }) => start <= index)?.title ?? "";
      groups.set(heading, [...(groups.get(heading) ?? []), readChange(item)]);
    });
  }
  const rank = (heading: string) => ["New", "Fixed"].indexOf(heading) + 1 || 3;
  return [...groups]
    .map(([heading, changes]) => ({ heading, changes }))
    .toSorted((left, right) => rank(left.heading) - rank(right.heading));
}

/** The entries of a release as GitHub stores them, without its generated full changelog. */
export function readNotes(body: string): Pick<DesktopUpdateReleaseNote, "items" | "sections"> {
  const items: string[] = [];
  const sections: { title: string; start: number }[] = [];
  for (const line of (body.split("<details")[0] ?? "").split(/\r?\n/)) {
    if (line.startsWith("### ")) sections.push({ title: line.slice(4), start: items.length });
    else if (line.startsWith("- ")) items.push(line.slice(2));
  }
  return { items, sections };
}

/** The first few changes, still in their groups. */
export function firstChanges(
  groups: ReadonlyArray<ChangeGroup>,
  limit: number,
): ReadonlyArray<ChangeGroup> {
  let left = limit;
  return groups.flatMap(({ heading, changes }) => {
    const shown = changes.slice(0, left);
    left -= shown.length;
    return shown.length === 0 ? [] : [{ heading, changes: shown }];
  });
}
