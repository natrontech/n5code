import { describe, expect, it } from "vite-plus/test";

import { isExcludedFile, listNewFiles, toggleExcludedFile } from "./commitFiles";

const file = (path: string, insertions = 0) => ({ path, insertions, deletions: 0 });
const reviewed = (path: string, additions = 0) => ({
  path,
  previousPath: null,
  additions,
  deletions: 0,
});

describe("listNewFiles", () => {
  it("lists a new folder's files with their lines", () => {
    expect(
      listNewFiles(
        [file("a.ts", 3), file("new.ts"), file("src/")],
        [reviewed("a.ts", 9), reviewed("new.ts", 2), reviewed("src/b.ts", 5), reviewed("src/c.ts")],
      ),
    ).toEqual([file("a.ts", 3), file("new.ts", 2), file("src/b.ts", 5), file("src/c.ts")]);
  });

  it("keeps the folder when the review has no list or doesn't know it", () => {
    expect(listNewFiles([file("src/")], undefined)).toEqual([file("src/")]);
    expect(listNewFiles([file("src/")], [reviewed("srcs/b.ts", 5)])).toEqual([file("src/")]);
  });
});

describe("excluded files", () => {
  const files = [file("src/a.ts"), file("src/b.ts"), file("c.ts")];

  it("stay out when their folder turns into files, and back", () => {
    expect(files.map(({ path }) => isExcludedFile(path, new Set(["src/"])))).toEqual([
      true,
      true,
      false,
    ]);
    expect(isExcludedFile("src/", new Set(["src/a.ts"]))).toBe(true);
    expect(isExcludedFile("src.ts", new Set(["src/"]))).toBe(false);
  });

  it("toggle one by one, also below an excluded folder", () => {
    expect([...toggleExcludedFile("c.ts", new Set(), files)]).toEqual(["c.ts"]);
    expect([...toggleExcludedFile("c.ts", new Set(["c.ts", "gone.ts"]), files)]).toEqual([
      "gone.ts",
    ]);
    expect([...toggleExcludedFile("src/a.ts", new Set(["src/"]), files)]).toEqual(["src/b.ts"]);
    expect([...toggleExcludedFile("src/", new Set(["src/a.ts"]), [file("src/")])]).toEqual([]);
  });
});
