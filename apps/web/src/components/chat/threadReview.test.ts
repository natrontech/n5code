import { describe, expect, it } from "vite-plus/test";

import { reviewFolders, reviewOf } from "./threadReview";

const lib = { repositoryPath: "/code/lib", worktreePath: "/work/lib", name: "lib" };
const lines = (insertions: number, deletions = 0) => ({ insertions, deletions });

describe("the review of a thread with several repositories", () => {
  const folders = reviewFolders("/work/app", { projectIsWorktree: true, repositories: [lib] });

  it("counts every repository and names the one on screen", () => {
    const review = reviewOf(folders, [lines(1), lines(2, 3)], "/code/lib");
    expect([review.insertions, review.deletions]).toEqual([3, 3]);
    expect(review.shown?.cwd).toBe("/work/lib");
    expect(reviewOf(folders, [lines(1), lines(2)], null).shown?.cwd).toBe("/work/app");
  });

  it("shows none when the picked repository is unknown or unchanged", () => {
    expect(reviewOf(folders, [lines(1), lines(2)], "/code/gone").shown).toBeUndefined();
    expect(reviewOf(folders, [null, lines(2)], null)).toMatchObject({
      shown: undefined,
      changed: [{ cwd: "/work/lib" }],
    });
  });

  it("leaves out a project folder that is no repository", () => {
    const plain = { projectIsWorktree: false, repositories: [lib] };
    expect(reviewFolders("/work/app", plain).map((folder) => folder.cwd)).toEqual(["/work/lib"]);
    expect(reviewFolders("/work/app", null)).toHaveLength(1);
  });
});
