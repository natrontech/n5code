import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useQuietThreadShell } from "~/state/entities";
import { useIsShared } from "~/state/n5";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";
import { resolveChangesTotals } from "../GitActionsControl.logic";
import { DiffStatLabel } from "./DiffStatLabel";

/** Natron: how much a thread's agent changed, one click from the review. */
export function ThreadHeaderChanges(props: {
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string;
  readonly onOpen: () => void;
}) {
  const { environmentId } = props.threadRef;
  const gt = useGT();
  const shared = useIsShared(environmentId);
  const worktreePath = useQuietThreadShell(props.threadRef)?.worktreePath ?? null;
  const status = useEnvironmentQuery(
    vcsEnvironment.status({ environmentId, input: { cwd: props.cwd } }),
  );
  const totals = resolveChangesTotals(status.data);
  // On a box, changes in a project's own folder can be anyone's.
  if ((shared && worktreePath === null) || !totals || totals.insertions + totals.deletions === 0)
    return null;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={gt`See what changed and comment on it`}
      render={<Button size="xs" variant="ghost" onClick={props.onOpen} />}
    >
      <span className="sr-only @md/thread-head:not-sr-only">
        {gt({ context: "verb, look at the changes" })`Review`}
      </span>
      <DiffStatLabel layout="inline" additions={totals.insertions} deletions={totals.deletions} />
    </SharedTooltipTrigger>
  );
}
