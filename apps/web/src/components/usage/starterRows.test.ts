import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { StarterTotals } from "@t3tools/shared/usageMerge";
import { describe, expect, it } from "vite-plus/test";

import { starterRows, tellsStartersApart } from "./starterRows";

const used = (
  startedBy: StarterTotals["startedBy"],
  costUsd: number,
  environmentId = "box",
): StarterTotals => ({
  environmentId: environmentId as EnvironmentId,
  startedBy,
  costUsd,
  totalTokens: costUsd * 100,
});
const person = (name: string) => ({ name, schedule: false });

describe("starterRows", () => {
  it("adds up one person's machines and keeps a schedule of the same name apart", () => {
    const rows = starterRows(
      [
        used(person("Person B"), 2),
        used(person("Person B"), 3, "laptop"),
        used({ name: "Person B", schedule: true }, 1),
        used(null, 9),
      ],
      ({ startedBy }) => startedBy?.name ?? "",
      "cost",
    );
    expect(rows.map((row) => [row.kind, row.name, row.costUsd])).toEqual([
      ["outside", "", 9],
      ["person", "Person B", 5],
      ["schedule", "Person B", 1],
    ]);
    expect(tellsStartersApart(rows)).toBe(true);
  });

  it("says nothing when only one person is known", () => {
    const rows = starterRows([used(person("Person B"), 2), used(null, 9)], () => "You", "tokens");
    expect(tellsStartersApart(rows)).toBe(false);
  });
});
