import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT } from "gt-react";
import { PauseIcon } from "lucide-react";

import { RelativeTime } from "~/components/RelativeTime";
import { Button } from "~/components/ui/button";
import { useEnvironment } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { hasUpkeep } from "~/state/upkeep";
import { useActOnUpkeep } from "./useUpkeepActions";

/** Natron: one switch that keeps every schedule of a box from starting. */
export function SchedulesPause({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const environment = useEnvironment(environmentId);
  const query = useEnvironmentQuery(
    environment !== null && hasUpkeep(environment)
      ? serverEnvironment.liveUpkeep({ environmentId, input: {} })
      : null,
  );
  const { act, pending } = useActOnUpkeep(environmentId, query.refresh);
  const mayAct = useAtomValue(serverEnvironment.actOnUpkeep.permissionAtom(environmentId));
  if (query.data === null) return null;
  const { paused } = query.data;
  if (paused === null) {
    return mayAct ? (
      <Button
        size="xs"
        variant="ghost-muted"
        disabled={pending}
        onClick={() => void act({ type: "pause" })}
      >
        <PauseIcon />
        <T>Pause all</T>
      </Button>
    ) : null;
  }
  return (
    <div
      role="status"
      className="flex w-full items-center gap-3 rounded-xl border border-warning/32 bg-warning/8 px-3 py-2.5"
    >
      <PauseIcon aria-hidden className="size-4 shrink-0 text-warning-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-medium">
          {paused.by === null
            ? gt`All schedules on this box are paused`
            : gt`${{ name: paused.by }} paused all schedules on this box`}
          {paused.at === null ? null : (
            <span className="ms-2 text-xs font-normal text-muted-foreground">
              <RelativeTime timestamp={paused.at} />
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          <T>No run starts by itself until someone resumes them. Runs at work go on.</T>
        </p>
      </div>
      {mayAct ? (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => void act({ type: "resume" })}
        >
          <T>Resume</T>
        </Button>
      ) : null}
    </div>
  );
}
