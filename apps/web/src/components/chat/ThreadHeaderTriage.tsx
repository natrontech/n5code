import { canSnooze, effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { AuthOrchestrationOperateScope, type ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { CircleCheckIcon, ClockIcon } from "lucide-react";
import type { MouseEvent } from "react";

import { Button } from "~/components/ui/button";
import { useNowMinute } from "~/hooks/useNowMinute";
import type { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { readLocalApi } from "~/localApi";
import { useQuietThreadShell } from "~/state/entities";
import { WORKING } from "~/state/n5";
import { useEnvironmentScopeDenied } from "~/state/session";

/** Natron: Snooze and Settle as labelled buttons, running the thread menu's own actions. */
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
    <span className="hidden shrink-0 items-center gap-1 lg:flex">
      {settled ? null : snoozed ? (
        <Button size="xs" variant="ghost" onClick={() => void props.readMenu()?.run("unsnooze")}>
          <ClockIcon />
          {gt({ context: "verb, wake a snoozed thread" })`Wake`}
        </Button>
      ) : (
        <Button
          size="xs"
          variant="ghost"
          aria-haspopup="menu"
          disabled={!canSnooze(thread, { now })}
          onClick={openSnooze}
        >
          <ClockIcon />
          {gt({ context: "verb, snooze the thread" })`Snooze`}
        </Button>
      )}
      <Button
        size="xs"
        variant="ghost"
        onClick={() => void props.readMenu()?.run(settled ? "unsettle" : "settle")}
      >
        <CircleCheckIcon />
        {settled
          ? gt({ context: "verb, un-settle the thread" })`Un-settle`
          : gt({ context: "verb, settle the thread" })`Settle`}
      </Button>
    </span>
  );
}
