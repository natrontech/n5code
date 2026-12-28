import type { TaskFolder } from "@t3tools/contracts/workspaceFolders";

/** A folder the review can show. Without a path and name it is the thread's own. */
export interface ReviewFolder {
  readonly repositoryPath: string | null;
  readonly name: string | null;
  readonly cwd: string;
}

interface Lines {
  readonly insertions: number;
  readonly deletions: number;
}

/** The thread's own folder, or with a task folder each repository it has a worktree of. */
export function reviewFolders(
  cwd: string,
  taskFolder: Pick<TaskFolder, "projectIsWorktree" | "repositories"> | null,
): readonly ReviewFolder[] {
  const own = { repositoryPath: null, name: null, cwd };
  if (taskFolder === null) return [own];
  return [
    ...(taskFolder.projectIsWorktree ? [own] : []),
    ...taskFolder.repositories.map((repository) => ({
      repositoryPath: repository.repositoryPath,
      name: repository.name,
      cwd: repository.worktreePath,
    })),
  ];
}

/** The folders with changes, their sum, and which of them the diff shows. */
export function reviewOf(
  folders: readonly ReviewFolder[],
  totals: readonly (Lines | null)[],
  picked: string | null,
) {
  const changed = folders.flatMap((folder, index) => {
    const { insertions = 0, deletions = 0 } = totals[index] ?? {};
    return insertions + deletions > 0 ? [{ ...folder, insertions, deletions }] : [];
  });
  return {
    changed,
    shown: changed.find((folder) => folder.repositoryPath === picked),
    insertions: changed.reduce((sum, folder) => sum + folder.insertions, 0),
    deletions: changed.reduce((sum, folder) => sum + folder.deletions, 0),
  };
}
