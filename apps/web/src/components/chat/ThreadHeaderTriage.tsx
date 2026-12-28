import { canSnooze, effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { CircleCheckIcon, ClockIcon, RepeatIcon } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useNowMinute } from "~/hooks/useNowMinute";
import type { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { readLocalApi } from "~/localApi";
import { useQuietThreadShell } from "~/state/entities";
import { WORKING } from "~/state/n5";
import { useEnvironmentScopeDenied } from "~/state/session";

/** Natron: what comes next for a thread, as labelled buttons running the thread menu's actions. */
export function ThreadHeaderTriage(props: {
  readonly threadRef: ScopedThreadRef;
  readonly readMenu: ReturnType<typeof useThreadActionMenu>["readMenu"];
}) {
  const gt = useGT();
  const now = `${useNowMinute()}:00.000Z`;
  const thread = useQuietThreadShell(props.threadRef);
  const denied = useEnvironmentScopeDenied(
    props.threadRef.environmentId,
    AuthOrchestrationOperateScope,
  );
  if (
    denied ||
    thread === null ||
    thread.latestRun === null ||
    WORKING.has(resolveThreadListStatus(thread))
  ) {
    return null;
  }
  const settled = thread.settledOverride === "settled";
  const snoozed = effectiveSnoozed(thread, { now });
  const openSnooze = (event: MouseEvent<HTMLButtonElement>) => {
    const menu = props.readMenu();
    const presets = menu?.items.find((item) => item.id === "snooze")?.children;
    const api = readLocalApi();
    if (!menu || !presets || !api) return;
    const rect = event.currentTarget.getBoundingClientRect();
    void api.contextMenu.show(presets, { x: rect.left, y: rect.bottom + 4 }).then((action) => {
      if (action !== null) void menu.run(action);
    });
  };
  return (
    <span className="hidden shrink-0 items-center gap-1 @xs/thread-head:flex">
      <SharedTooltipTrigger
        side="bottom"
        label={gt`Run this again by itself, every day or at any time you set`}
        render={
          <Button
            size="xs"
            variant="ghost"
            onClick={() => void props.readMenu()?.run("repeat-on-schedule")}
          />
        }
      >
        <RepeatIcon />
        <Label>{gt({ context: "verb, repeat the thread on a schedule" })`Repeat`}</Label>
      </SharedTooltipTrigger>
      {settled ? null : snoozed ? (
        <Button size="xs" variant="ghost" onClick={() => void props.readMenu()?.run("unsnooze")}>
          <ClockIcon />
          <Label>{gt({ context: "verb, wake a snoozed thread" })`Wake`}</Label>
        </Button>
      ) : (
        <SharedTooltipTrigger
          side="bottom"
          label={gt`Hide this thread until later`}
          render={
            <Button
              size="xs"
              variant="ghost"
              aria-haspopup="menu"
              disabled={!canSnooze(thread, { now })}
              onClick={openSnooze}
            />
          }
        >
          <ClockIcon />
          <Label>{gt({ context: "verb, snooze the thread" })`Snooze`}</Label>
        </SharedTooltipTrigger>
      )}
      <SharedTooltipTrigger
        side="bottom"
        label={
          settled
            ? gt`Put this thread back into the list`
            : gt`Done: move this thread to Settled at the bottom of the sidebar`
        }
        render={
          <Button
            size="xs"
            variant="ghost"
            onClick={() => void props.readMenu()?.run(settled ? "unsettle" : "settle")}
          />
        }
      >
        <CircleCheckIcon />
        <Label>
          {settled
            ? gt({ context: "verb, un-settle the thread" })`Un-settle`
            : gt({ context: "verb, settle the thread" })`Settle`}
        </Label>
      </SharedTooltipTrigger>
    </span>
  );
}

/** The words give way to the thread's title first; the icon and its tooltip stay. */
const Label = ({ children }: { readonly children: ReactNode }) => (
  <span className="sr-only @2xl/thread-head:not-sr-only">{children}</span>
);
