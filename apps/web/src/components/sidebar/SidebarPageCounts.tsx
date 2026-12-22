import { useAtomValue } from "@effect/atom-react";
import { T } from "gt-react";

import { useBoxTrouble } from "~/components/boxes/boxTrouble";
import { PersonMark } from "~/components/team/PersonMark";
import { cn } from "~/lib/utils";
import { useQuietThreadShells } from "~/state/entities";
import { countThreads, useAccessSnapshots, useOwnLabel, useScheduledTaskLists } from "~/state/n5";
import { mcpFailuresByEnvironmentAtom } from "~/state/presentation";

// Natron: the numbers beside the sidebar's pages, and who this client is.

export function useSidebarPageCounts() {
  const access = useAccessSnapshots();
  const taskLists = useScheduledTaskLists();
  const threads = useQuietThreadShells();
  const boxWarnings = useBoxTrouble().length;
  const mcpFailures = useAtomValue(mcpFailuresByEnvironmentAtom);
  let online = 0;
  for (const { snapshot } of access) {
    online += snapshot?.clientSessions.filter((session) => session.connected).length ?? 0;
  }
  let schedules = 0;
  for (const { tasks } of taskLists) {
    schedules += tasks?.filter((task) => task.enabled).length ?? 0;
  }
  let connectorFailures = 0;
  for (const entry of mcpFailures) connectorFailures += entry.failures.length;
  return {
    online,
    schedules,
    failed: countThreads(threads).failed,
    boxWarnings,
    connectorFailures,
  };
}

const TONES = {
  muted: "text-sidebar-muted-foreground",
  online: "text-sidebar-muted-foreground",
  warning: "text-warning-foreground",
  destructive: "text-destructive",
} as const;

/** A page's count; nothing when it is zero. */
export function SidebarPageCount(props: {
  readonly value: number;
  readonly tone: keyof typeof TONES;
}) {
  if (props.value === 0) return null;
  return (
    <span
      className={cn("ms-auto flex items-center gap-1 text-2xs tabular-nums", TONES[props.tone])}
    >
      {props.tone === "online" ? (
        <span aria-hidden className="size-1.5 rounded-full bg-success" />
      ) : null}
      {props.value}
    </span>
  );
}

/** The name this client shows to others, as the box recorded it at pairing. */
export function SidebarOwnLabel() {
  const label = useOwnLabel();
  if (label === null) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 px-2 text-xs text-sidebar-muted-foreground">
      <PersonMark label={label} className="size-5" />
      <span className="min-w-0 truncate">{label}</span>
      <span className="ms-auto shrink-0">
        <T>You</T>
      </span>
    </div>
  );
}
