import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T } from "gt-react";
import { LockIcon, UsersIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { useIsShared } from "~/state/n5";

/** Natron: who sees a machine's schedules, and what has to be on for them to run. */
export function ScheduleReach(props: {
  readonly environmentId: EnvironmentId;
  readonly className?: string;
}) {
  const shared = useIsShared(props.environmentId);
  if (shared === null) return null;
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-xs text-muted-foreground [&>svg]:mt-0.5 [&>svg]:size-3 [&>svg]:shrink-0",
        props.className,
      )}
    >
      {shared ? <UsersIcon aria-hidden /> : <LockIcon aria-hidden />}
      <span className="whitespace-normal">
        {shared ? (
          <T>Runs around the clock. Everyone on this box sees it.</T>
        ) : (
          <T>
            Only you see it. It runs while N5 Code is open and this computer is awake, and skips a
            set time it missed.
          </T>
        )}
      </span>
    </p>
  );
}
