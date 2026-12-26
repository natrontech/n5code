import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import {
  deriveLatestContextWindowSnapshot,
  keptProviderTurns,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import { T, useGT } from "gt-react";

import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { useQuietThreadProjection, useQuietThreadVisibleTurnItems } from "~/state/entities";
import { useEnvironment } from "~/state/environments";
import { useIsShared } from "~/state/n5";
import { ComposerControl } from "./ComposerControl";
import { useComposerMenuProps } from "./composerEventScope";
import { ThreadDetailsContext, ThreadDetailsUsage } from "./ThreadDetailsUsage";

/**
 * Natron: how full the thread's context is, as a ring beside the send button; a click shows it in
 * numbers with the plan's limits. It reads the thread itself, so only the ring follows live usage.
 */
export function ComposerUsage(props: {
  readonly environmentId: EnvironmentId;
  /** Null for a draft. */
  readonly threadRef: ScopedThreadRef | null;
  readonly providerInstanceId: ProviderInstanceId;
  readonly model: string;
  readonly cwd: string | null;
}) {
  const gt = useGT();
  const projection = useQuietThreadProjection(props.threadRef)?.projection ?? null;
  const items = useQuietThreadVisibleTurnItems(props.threadRef);
  const sources = useEnvironment(props.environmentId)?.serverConfig?.usageLimitSources ?? [];
  const shared = useIsShared(props.environmentId);
  const layerProps = useComposerMenuProps();
  const providerThread = projection?.providerThreads.find(
    (thread) => thread.id === projection.thread.activeProviderThreadId,
  );
  const context = deriveLatestContextWindowSnapshot(
    items,
    latestProviderTurnTokenUsage(
      projection ? keptProviderTurns(projection) : [],
      projection,
      providerThread,
    ),
    providerThread,
  );
  const percent = context?.usedPercentage ?? null;
  const used = percent === null ? 0 : Math.round(Math.max(0, Math.min(100, percent)));
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ComposerControl
            aria-label={
              percent === null ? gt`Context and limits` : gt`Context ${{ used }}% used, and limits`
            }
          />
        }
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-4 -rotate-90">
          <circle
            cx={8}
            cy={8}
            r={6}
            fill="none"
            strokeWidth={2.5}
            className="stroke-muted-foreground/25"
          />
          {used > 0 ? (
            <circle
              cx={8}
              cy={8}
              r={6}
              fill="none"
              strokeWidth={2.5}
              pathLength={100}
              strokeDasharray={`${used} 100`}
              className={
                used >= 90 ? "stroke-error" : used >= 80 ? "stroke-warning" : "stroke-primary"
              }
            />
          ) : null}
        </svg>
        {percent === null ? null : (
          <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
            {used}%
          </span>
        )}
      </PopoverTrigger>
      <PopoverPopup side="top" align="end" width="md" padding="none" {...layerProps}>
        {context === null ? null : <ThreadDetailsContext usage={context} />}
        <ThreadDetailsUsage
          environmentId={props.environmentId}
          providerInstanceId={props.providerInstanceId}
          model={props.model}
          sources={sources}
          cwd={props.cwd}
        />
        <p className="px-4.5 pt-2 pb-3 text-xs text-muted-foreground">
          {context === null ? (
            <T>Context shows after the first reply.</T>
          ) : shared ? (
            <T>Everyone on this box shares these limits.</T>
          ) : (
            <T>Context is what the agent still remembers of this thread.</T>
          )}
        </p>
      </PopoverPopup>
    </Popover>
  );
}
