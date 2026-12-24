import { runStopReasonLabel } from "@t3tools/client-runtime/contract-labels";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { useMessages } from "gt-react";

import { useStableCallback } from "~/hooks/useStableCallback";
import { orchestrationEnvironment } from "~/state/orchestration";
import { useEnvironmentQuery } from "~/state/query";
import { useSidebarRowSubscriptionLease } from "../Sidebar.logic";
import { replyLine } from "./replyLine";

/** Natron: how a run ended: the agent's last words, or what cut it off. Read only on screen. */
export function LastReply(props: { readonly thread: EnvironmentThreadShell }) {
  const { thread } = props;
  const m = useMessages();
  const { leaseLiveStatus, rowRef } = useSidebarRowSubscriptionLease(false);
  const ref = useStableCallback((node: HTMLSpanElement | null) =>
    rowRef(node?.parentElement ?? null),
  );
  const status = thread.latestRun?.status;
  // A cut-off run whose question still waits is not over.
  const stopped =
    (status === "interrupted" || status === "cancelled") &&
    resolveThreadListStatus(thread) === "ready";
  const completedAt =
    stopped || status === "completed" ? (thread.latestRun?.completedAt ?? null) : null;
  const replies = useEnvironmentQuery(
    leaseLiveStatus && completedAt !== null
      ? orchestrationEnvironment.threadTitles({
          environmentId: thread.environmentId,
          input: { threadIds: [thread.id], lastRepliesAt: completedAt },
        })
      : null,
  );
  const reply = status === "failed" ? thread.runtime?.lastError : replies.data?.[thread.id];
  return (
    <span
      ref={ref}
      className="min-w-0 truncate @max-md:line-clamp-2 @max-md:whitespace-normal"
      data-last-reply=""
    >
      {/* A box on an older version answers with the title. */}
      {reply && reply !== thread.title
        ? replyLine(stopped ? runStopReasonLabel(reply, m) : reply)
        : null}
    </span>
  );
}
