import type { MergedUsage } from "@t3tools/shared/usageMerge";
import { formatPercent, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { T, useGT, useLocale } from "gt-react";
import { CalendarClockIcon, TerminalIcon } from "lucide-react";

import { useScheduledTaskLists, useStarterName } from "~/state/n5";
import { PersonMark } from "../team/PersonMark";
import { starterRows, type StarterRow } from "./starterRows";

/** Natron: a merged usage by the people and schedules that started it. */
export function useStarterRows(merged: MergedUsage, metric: "cost" | "tokens"): StarterRow[] {
  const starterName = useStarterName();
  return starterRows(
    merged.starters,
    ({ environmentId, startedBy }) =>
      starterName({
        environmentId,
        createdByClient: { sessionId: "usage", label: startedBy?.name ?? "" },
      }),
    metric,
  );
}

/**
 * Who made each schedule, by its name, which is all that usage keeps of it.
 * ponytail: a deleted or renamed schedule shows no maker; store it with the usage if that matters.
 */
function useScheduleMakers(): ReadonlyMap<string, string> {
  const starterName = useStarterName();
  return new Map(
    useScheduledTaskLists().flatMap(({ environmentId, tasks }) =>
      (tasks ?? []).map(
        ({ title, createdByClient = null }) =>
          [title, starterName({ environmentId, createdByClient })] as const,
      ),
    ),
  );
}

function StarterMark({ row }: { readonly row: StarterRow }) {
  if (row.kind === "person") return <PersonMark label={row.name} />;
  const Icon = row.kind === "schedule" ? CalendarClockIcon : TerminalIcon;
  return <Icon aria-hidden className="mx-1 size-4 shrink-0 text-muted-foreground" />;
}

/** `sharesOnly` is for a plan's limits: they have no price, so only the share counts there. */
export function UsageStarters(props: {
  readonly rows: readonly StarterRow[];
  readonly metric: "cost" | "tokens";
  readonly sharesOnly?: boolean;
}) {
  const gt = useGT();
  const makers = useScheduleMakers();
  const locale = useLocale();
  const valueOf = (row: StarterRow) => (props.metric === "tokens" ? row.totalTokens : row.costUsd);
  const total = props.rows.reduce((sum, row) => sum + valueOf(row), 0);
  const peak = props.rows.reduce((max, row) => Math.max(max, valueOf(row)), 0);
  const label = props.sharesOnly ? gt`Who used it, last 7 days` : gt`Who used it`;
  return (
    <table className="w-full text-sm" aria-label={label}>
      <thead>
        <tr className="border-b border-border text-right text-xs text-muted-foreground">
          <th className="w-full py-2 pl-2 text-left font-normal">{label}</th>
          {props.sharesOnly ? null : <th className="py-2 pl-6 font-normal">{gt`Cost`}</th>}
          <th className={props.sharesOnly ? "py-2 pr-2 pl-6 font-normal" : SHARE_HEAD}>
            <T context="column heading, percentage share">Share</T>
          </th>
          {props.sharesOnly ? null : <th className="py-2 pr-2 pl-6 font-normal">{gt`Tokens`}</th>}
        </tr>
      </thead>
      <tbody>
        {props.rows.map((row) => (
          <tr
            key={row.key}
            className="border-b border-border/50 text-right whitespace-nowrap text-muted-foreground tabular-nums"
          >
            <td className="w-full max-w-0 py-2.5 pl-2">
              <span className="flex min-w-0 items-center gap-2.5 text-left">
                <StarterMark row={row} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 whitespace-normal">
                    <span className="line-clamp-3 wrap-anywhere text-foreground">
                      {row.kind === "outside"
                        ? gt`Started outside N5`
                        : row.name || gt`Devices without a name`}
                    </span>
                    {row.kind === "schedule" ? (
                      <span className="line-clamp-2 text-xs wrap-anywhere">
                        {makers.get(row.name)}
                      </span>
                    ) : null}
                  </span>
                  {valueOf(row) > 0 ? (
                    <span aria-hidden className="block h-0.5 max-w-48">
                      <span
                        className="block h-full rounded-full bg-foreground/40"
                        style={{ width: `max(0.5rem, ${(valueOf(row) / peak) * 100}%)` }}
                      />
                    </span>
                  ) : null}
                </span>
              </span>
            </td>
            {props.sharesOnly ? null : (
              <td className="py-2.5 pl-6 text-foreground">{formatUsd(row.costUsd, locale)}</td>
            )}
            <td className={props.sharesOnly ? "py-2.5 pr-2 pl-6 text-foreground" : SHARE_CELL}>
              {total === 0 ? "" : formatPercent(valueOf(row) / total, undefined, locale)}
            </td>
            {props.sharesOnly ? null : (
              <td className="py-2.5 pr-2 pl-6">{formatTokens(row.totalTokens, locale)}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const SHARE_HEAD = "hidden py-2 pl-6 font-normal sm:table-cell";
const SHARE_CELL = "hidden py-2.5 pl-6 sm:table-cell";
