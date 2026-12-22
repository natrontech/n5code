import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentId, ScheduledTaskId } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { cn } from "~/lib/utils";
import { useQuietThreadShells } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";

const SHOWN_RUNS = 5;

/** Natron: a schedule's last runs, oldest first, each a link to the thread it started. */
export function ScheduleLastRuns(props: {
  readonly environmentId: EnvironmentId;
  readonly taskId: ScheduledTaskId;
}) {
  const gt = useGT();
  const runs = useQuietThreadShells()
    .filter(
      (thread) =>
        thread.environmentId === props.environmentId &&
        thread.deletedAt === null &&
        thread.latestRun !== null &&
        scheduledTaskIdOfOrigin(thread.createdByClient) === props.taskId,
    )
    .sort((left, right) => activityMs(right) - activityMs(left))
    .slice(0, SHOWN_RUNS)
    .reverse();
  if (runs.length === 0) return null;
  return (
    <span className="flex items-center gap-1">
      <span>{gt`Last runs`}</span>
      {runs.map((thread) => {
        const status = runStatusPresentation(gt, thread);
        const label = status?.label ?? gt`Open thread`;
        return (
          <SharedTooltipTrigger
            key={thread.id}
            render={
              <Link
                to="/$environmentId/$threadId"
                params={buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id))}
                aria-label={gt`Run ${{ title: thread.title }}: ${{ status: label }}`}
                className={cn(
                  "flex size-4 items-center justify-center rounded-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  status?.className ?? "text-muted-foreground",
                )}
              />
            }
            label={
              <>
                {label} · <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
              </>
            }
          >
            <span aria-hidden className="size-2 rounded-full bg-current" />
          </SharedTooltipTrigger>
        );
      })}
    </span>
  );
}

const activityMs = (thread: EnvironmentThreadShell) =>
  Date.parse(resolveThreadActivityTimestamp(thread) ?? "") || 0;
