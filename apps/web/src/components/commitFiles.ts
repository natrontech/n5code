import type { VcsStatusResult } from "@t3tools/contracts/git";
import type { ReviewDiffFileStat } from "@t3tools/contracts/review";

type CommitFile = VcsStatusResult["workingTree"]["files"][number];

const isInside = (path: string, folder: string) => folder.endsWith("/") && path.startsWith(folder);

/** A folder stands for its files and the other way round: the list can change between them. */
const covers = (a: string, b: string) => a === b || isInside(a, b) || isInside(b, a);

/**
 * Natron: Git status names a new folder once and counts no lines of new files. The review's list
 * has both. Without it (still loading, too many files) a folder stays one entry.
 */
export function listNewFiles(
  files: ReadonlyArray<CommitFile>,
  reviewed: ReadonlyArray<ReviewDiffFileStat> | undefined,
): ReadonlyArray<CommitFile> {
  if (reviewed === undefined) return files;
  const byPath = new Map(reviewed.map((file) => [file.path, file]));
  return files.flatMap((file) => {
    if (file.insertions + file.deletions > 0) return [file];
    const exact = byPath.get(file.path);
    const found = exact ? [exact] : reviewed.filter(({ path }) => isInside(path, file.path));
    if (found.length === 0) return [file];
    return found.map(({ path, additions, deletions }) => ({
      path,
      insertions: additions,
      deletions,
    }));
  });
}

export const isExcludedFile = (path: string, excluded: ReadonlySet<string>): boolean =>
  excluded.has(path) || [...excluded].some((other) => covers(path, other));

/** Taking one file of an excluded folder back in leaves its other files out. */
export function toggleExcludedFile(
  path: string,
  excluded: ReadonlySet<string>,
  files: ReadonlyArray<CommitFile>,
): ReadonlySet<string> {
  if (!isExcludedFile(path, excluded)) return new Set([...excluded, path]);
  const siblings = files.filter((file) => isExcludedFile(file.path, excluded));
  return new Set(
    [...excluded, ...siblings.map((file) => file.path)].filter((other) => !covers(path, other)),
  );
}
