import type { StarterTotals } from "@t3tools/shared/usageMerge";

export interface StarterRow {
  readonly key: string;
  readonly kind: "person" | "schedule" | "outside";
  /** Empty for devices without a name and for sessions outside N5. */
  readonly name: string;
  readonly costUsd: number;
  readonly totalTokens: number;
}

/** Usage by who started it, most first. One person's devices and machines are one row. */
export function starterRows(
  starters: readonly StarterTotals[],
  nameOf: (starter: StarterTotals) => string,
  metric: "cost" | "tokens",
): StarterRow[] {
  const rows = new Map<string, StarterRow>();
  for (const starter of starters) {
    const { startedBy } = starter;
    const kind = startedBy === null ? "outside" : startedBy.schedule ? "schedule" : "person";
    const name = kind === "person" ? nameOf(starter) : (startedBy?.name ?? "");
    const key = `${kind}:${name}`;
    const row = rows.get(key);
    rows.set(key, {
      key,
      kind,
      name,
      costUsd: (row?.costUsd ?? 0) + starter.costUsd,
      totalTokens: (row?.totalTokens ?? 0) + starter.totalTokens,
    });
  }
  const value = (row: StarterRow) => (metric === "tokens" ? row.totalTokens : row.costUsd);
  return [...rows.values()].sort((left, right) => value(right) - value(left));
}

/** One starter alone answers nothing, and neither does a server that cannot tell them apart. */
export const tellsStartersApart = (rows: readonly StarterRow[]) =>
  rows.filter((row) => row.kind !== "outside").length > 1;
