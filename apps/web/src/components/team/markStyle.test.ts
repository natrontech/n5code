import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import { cleanInitials, missingMarks, newestMarks, PLAIN_MARK } from "./markStyle";

it("takes each person's newest mark, whichever box has it", () => {
  const old = { ...PLAIN_MARK, color: "#a5d3f7", at: 1 };
  const next = { ...PLAIN_MARK, icon: "rocket", at: 2 };
  expect([...newestMarks([{ "Person B": next }, { "Person B": old, "Person C": old }])]).toEqual([
    ["Person B", next],
    ["Person C", old],
  ]);
});

it("carries only your own newest mark to boxes that lack it", () => {
  const old = { ...PLAIN_MARK, color: "#a5d3f7", at: 1 };
  const next = { ...PLAIN_MARK, icon: "rocket", at: 2 };
  const box = (id: string, name: string | null, marks: Record<string, typeof old>) => ({
    environmentId: EnvironmentId.make(id),
    name,
    marks,
  });
  const missing = missingMarks([
    box("has it", "Person B", { "Person B": next, "Person C": next }),
    box("is behind", "Person B", { "Person B": old, "Person C": old }),
    box("is new", "Person B", {}),
    box("no name", null, {}),
  ]);
  expect(missing).toEqual([
    { environmentId: "is behind", name: "Person B", mark: next },
    { environmentId: "is new", name: "Person B", mark: next },
  ]);
});

it("keeps two letters or digits", () => {
  expect(["j l", "über", "🚀7", " - "].map(cleanInitials)).toEqual(["JL", "ÜB", "7", ""]);
});
