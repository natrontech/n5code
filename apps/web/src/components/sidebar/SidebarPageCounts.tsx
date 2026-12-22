import { useAtomValue } from "@effect/atom-react";

import { useBoxTrouble } from "~/components/boxes/boxTrouble";
import { cn } from "~/lib/utils";
import { useQuietThreadShells } from "~/state/entities";
import { countThreads, useScheduledTaskLists } from "~/state/n5";
import { mcpFailuresByEnvironmentAtom } from "~/state/presentation";
import { useTeamPeople } from "../team/useTeamPeople";

// Natron: the numbers beside the sidebar's pages, and who this client is.

export function useSidebarPageCounts() {
  const taskLists = useScheduledTaskLists();
  const threads = useQuietThreadShells();
  const boxWarnings = useBoxTrouble().length;
  const mcpFailures = useAtomValue(mcpFailuresByEnvironmentAtom);
  const online = useTeamPeople().filter((person) => person.online && person.name !== "").length;
  let schedules = 0;
  for (const { tasks } of taskLists) {
    schedules += tasks?.filter((task) => task.enabled).length ?? 0;
  }
  const { failed, needsPerson } = countThreads(threads);
  let connectorFailures = 0;
  for (const entry of mcpFailures) connectorFailures += entry.failures.length;
  return {
    online,
    schedules,
    failed,
    needsPerson,
    boxWarnings,
    connectorFailures,
  };
}

const TONES = {
  muted: "text-sidebar-muted-foreground",
  warning: "text-warning-foreground",
  destructive: "text-destructive",
} as const;

/** A page's count in words, such as "2 online"; nothing when it is zero. */
export function SidebarPageCount(props: {
  readonly value: number;
  readonly label: string;
  readonly tone: keyof typeof TONES;
}) {
  if (props.value === 0) return null;
  return (
    <span className={cn("ms-auto shrink-0 text-xs font-normal tabular-nums", TONES[props.tone])}>
      {props.label}
    </span>
  );
}
