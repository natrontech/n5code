export interface HistoryDay<A> {
  /** Local midnight. */
  readonly day: number;
  readonly runs: ReadonlyArray<A>;
}

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Natron: runs, newest first, in one group per local day. */
export function groupByDay<A extends { readonly atMs: number }>(
  runs: ReadonlyArray<A>,
): HistoryDay<A>[] {
  const days = new Map<number, A[]>();
  for (const run of runs) {
    const day = midnight(run.atMs);
    const known = days.get(day);
    if (known === undefined) days.set(day, [run]);
    else known.push(run);
  }
  return [...days].map(([day, group]) => ({ day, runs: group }));
}

/** 0 for today, 1 for yesterday. Counts calendar days, so a clock change does not matter. */
export const daysAgo = (day: number, today: number): number =>
  Math.round((midnight(today) - day) / 86_400_000);
