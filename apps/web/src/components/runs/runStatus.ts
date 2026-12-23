import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  limitResumesAt,
  resolveThreadListStatus,
  wasScheduledRunStopped,
} from "@t3tools/client-runtime/state/thread-status";
import type { useGT } from "gt-react";

import { resolveThreadStatusPresentation } from "~/components/sidebar/SidebarThreadRow";

type Gt = ReturnType<typeof useGT>;

/** Natron: the sidebar's status words, plus Done and Stopped for every finished run, read or not. */
export function runStatusPresentation(gt: Gt, thread: EnvironmentThreadShell) {
  const status = resolveThreadListStatus(thread);
  if (status === "connecting") return { label: gt`Connecting`, className: "text-muted-foreground" };
  if (status === "reconnecting") {
    return { label: gt`Reconnecting`, className: "text-muted-foreground" };
  }
  if (status === "offline") return { label: gt`Offline`, className: "text-muted-foreground" };
  const latest = thread.latestRun?.status;
  return (
    resolveThreadStatusPresentation(gt, {
      status,
      goal: thread.goal?.status === "active",
      woke: false,
      unread: latest === "completed",
      resumesAt: limitResumesAt(thread),
    }) ??
    (latest === "interrupted" || latest === "cancelled"
      ? {
          label: gt`Stopped`,
          className: wasScheduledRunStopped(thread)
            ? "text-warning-foreground"
            : "text-muted-foreground",
        }
      : null)
  );
}
