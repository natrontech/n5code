import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import type { ReactNode } from "react";

import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { ThreadWork } from "~/components/team/ThreadWork";
import { cn } from "~/lib/utils";

const ROW =
  "flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** A thread, linked: two lines with a mark, or one line indented under its person. */
export function ThreadLine(props: {
  readonly thread: EnvironmentThreadShell;
  readonly place: string;
  readonly mark?: ReactNode;
}) {
  const gt = useGT();
  const { thread, mark } = props;
  const status = runStatusPresentation(gt, thread);
  return (
    <Link
      to="/$environmentId/$threadId"
      params={{ environmentId: thread.environmentId, threadId: thread.id }}
      className={cn(ROW, mark === undefined && "py-1.5 ps-12")}
    >
      {mark}
      <span
        className={cn(
          "flex min-w-0 flex-1",
          mark === undefined ? "items-baseline gap-2" : "flex-col",
        )}
      >
        <span className="truncate text-sm">{thread.title}</span>
        <span
          className={cn(
            "truncate text-xs text-muted-foreground",
            mark === undefined && "max-sm:hidden",
          )}
        >
          {props.place}
        </span>
      </span>
      <ThreadWork thread={thread} />
      {status ? (
        <span className={cn("shrink-0 text-xs font-medium", status.className)}>{status.label}</span>
      ) : null}
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
      </span>
    </Link>
  );
}
