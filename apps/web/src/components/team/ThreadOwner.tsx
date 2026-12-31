import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { useGT } from "gt-react";
import { CalendarClockIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { useQuietThreadShell } from "~/state/entities";
import { useOtherScheduleMaker, useOtherStarter } from "~/state/n5";
import { PersonMark } from "./PersonMark";

/** Natron: whose thread a search result is, before its project. Nothing for this person's own. */
export function ThreadOwner({
  threadRef,
  ownLine = false,
}: {
  readonly threadRef: ScopedThreadRef;
  /** On a phone, in a row that wraps, the rest of the line gets its own. */
  readonly ownLine?: boolean;
}) {
  const gt = useGT();
  const thread = useQuietThreadShell(threadRef);
  const starter = useOtherStarter(threadRef.environmentId, thread?.createdByClient);
  const scheduleMaker = useOtherScheduleMaker(threadRef.environmentId, thread?.createdByClient);
  if (starter === null) return null;
  const scheduled = scheduledTaskIdOfOrigin(starter) !== null;
  return (
    <>
      <span
        className={cn(
          "flex max-w-1/2 shrink-0 items-center gap-1",
          ownLine && "max-sm:max-w-full max-sm:basis-full",
        )}
      >
        {scheduled ? (
          <CalendarClockIcon aria-hidden className="size-3 shrink-0" />
        ) : (
          <PersonMark label={starter.label} small />
        )}
        <span className="truncate">
          {scheduleMaker ?? (starter.label === thread?.title ? gt`Scheduled` : starter.label)}
        </span>
      </span>
      <span className={cn("shrink-0", ownLine && "max-sm:hidden")}>·</span>
    </>
  );
}
