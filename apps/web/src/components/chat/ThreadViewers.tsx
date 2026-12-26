import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { useEffect } from "react";

import { PersonMark } from "~/components/team/PersonMark";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { retainBackgroundScope } from "~/lib/backgroundActivityReporter";
import { useOtherViewers } from "~/state/n5";

/** Natron: who else has this thread open right now. It also tells them that this person has. */
export function ThreadViewers(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const { environmentId, threadId } = props;
  const viewers = useOtherViewers(environmentId, threadId);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the box this thread is on screen, until it is left
  useEffect(
    () => retainBackgroundScope(environmentId, { type: "thread", threadId }),
    [environmentId, threadId],
  );
  if (viewers.length === 0) return null;
  const text = gt`Also here: ${{ names: viewers.join(", ") }}`;
  return (
    <SharedTooltipTrigger
      render={<span role="img" aria-label={text} className="relative mx-1 flex shrink-0" />}
      label={text}
    >
      <span className="flex -space-x-1">
        {viewers.slice(0, 3).map((name) => (
          <PersonMark key={name} label={name} className="ring-2 ring-background" />
        ))}
      </span>
      <span
        aria-hidden
        className="absolute -end-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-2 ring-background"
      />
    </SharedTooltipTrigger>
  );
}
