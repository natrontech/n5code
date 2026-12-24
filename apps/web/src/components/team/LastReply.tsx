import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";

import { useStableCallback } from "~/hooks/useStableCallback";
import { orchestrationEnvironment } from "~/state/orchestration";
import { useEnvironmentQuery } from "~/state/query";
import { useSidebarRowSubscriptionLease } from "../Sidebar.logic";
import { replyLine } from "./replyLine";

/** Natron: how a finished run ended, in the agent's own words. Read only while on screen. */
export function LastReply(props: { readonly thread: EnvironmentThreadShell }) {
  const { thread } = props;
  const { leaseLiveStatus, rowRef } = useSidebarRowSubscriptionLease(false);
  const ref = useStableCallback((node: HTMLSpanElement | null) =>
    rowRef(node?.parentElement ?? null),
  );
  const completedAt =
    thread.latestRun?.status === "completed" ? thread.latestRun.completedAt : null;
  const replies = useEnvironmentQuery(
    leaseLiveStatus && completedAt !== null
      ? orchestrationEnvironment.threadTitles({
          environmentId: thread.environmentId,
          input: { threadIds: [thread.id], lastRepliesAt: completedAt },
        })
      : null,
  );
  const reply = replies.data?.[thread.id];
  return (
    <span
      ref={ref}
      className="min-w-0 truncate @max-md:line-clamp-2 @max-md:whitespace-normal"
      data-last-reply=""
    >
      {/* A box on an older version answers with the title. */}
      {reply && reply !== thread.title ? replyLine(reply) : null}
    </span>
  );
}
