import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { CalendarClockIcon, ServerIcon } from "lucide-react";

import { PersonMark } from "~/components/team/PersonMark";
import { useQuietThreadShell } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { useOtherScheduleMaker, useOtherStarter } from "~/state/n5";

/**
 * Natron: which box a thread runs on and who started it, beside its title. The box shows only
 * when this client knows more than one; the starter only when it is someone else.
 */
export function ThreadHeaderOrigin(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const thread = useQuietThreadShell(scopeThreadRef(props.environmentId, props.threadId));
  const { environments } = useEnvironments();
  const starter = useOtherStarter(props.environmentId, thread?.createdByClient);
  const scheduleMaker = useOtherScheduleMaker(props.environmentId, thread?.createdByClient);
  const box =
    environments.length > 1
      ? (environments.find((environment) => environment.environmentId === props.environmentId)
          ?.label ?? null)
      : null;
  if (box === null && starter === null) return null;
  return (
    <span className="hidden min-w-0 shrink items-center gap-2.5 text-xs text-muted-foreground sm:flex">
      {box === null ? null : (
        <span className="flex min-w-0 items-center gap-1">
          <ServerIcon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{box}</span>
        </span>
      )}
      {starter === null ? null : (
        <span className="flex min-w-0 items-center gap-1">
          {scheduledTaskIdOfOrigin(starter) === null ? (
            <PersonMark label={starter.label} small />
          ) : (
            <CalendarClockIcon aria-hidden className="size-3 shrink-0" />
          )}
          <span className="truncate">{scheduleMaker ?? starter.label}</span>
        </span>
      )}
    </span>
  );
}
