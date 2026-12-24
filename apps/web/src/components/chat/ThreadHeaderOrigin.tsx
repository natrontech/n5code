import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { ScheduledTaskId } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarClockIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PersonMark } from "~/components/team/PersonMark";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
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
  const gt = useGT();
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
  const scheduleId = scheduledTaskIdOfOrigin(starter);
  return (
    <span className="hidden min-w-0 shrink items-center gap-2.5 text-xs text-muted-foreground sm:flex">
      {box === null ? null : (
        <Mark icon={<ServerIcon aria-hidden className="size-3 shrink-0" />} text={box} />
      )}
      {starter === null ? null : scheduleId === null ? (
        <Mark icon={<PersonMark label={starter.label} small />} text={starter.label} />
      ) : (
        <Link
          to="/schedules"
          search={{ environmentId: props.environmentId, taskId: ScheduledTaskId.make(scheduleId) }}
          className="flex min-w-0 rounded-sm [-webkit-app-region:no-drag] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Mark
            icon={<CalendarClockIcon aria-hidden className="size-3 shrink-0" />}
            text={
              scheduleMaker ??
              // A run carries its schedule's name as its title. Once is enough.
              (starter.label === thread?.title ? gt`Scheduled` : starter.label)
            }
          />
        </Link>
      )}
    </span>
  );
}

/** The words show only where the thread's title doesn't need the room. */
function Mark({ icon, text }: { readonly icon: ReactNode; readonly text: string }) {
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={text}
      render={<span role="img" aria-label={text} className="flex min-w-0 items-center gap-1" />}
    >
      {icon}
      <span className="hidden truncate @2xl/thread-head:block">{text}</span>
    </SharedTooltipTrigger>
  );
}
