import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { resolveThreadCurrentPullRequestLink } from "@t3tools/client-runtime/thread-pull-requests";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { pullRequestNumber } from "@t3tools/shared/pullRequestNumber";
import { T } from "gt-react";
import { CircleDotIcon, FilePenIcon } from "lucide-react";

import { useStableCallback } from "~/hooks/useStableCallback";
import { WORKING } from "~/state/n5";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";
import { PullRequestStateGlyph } from "../pullRequest/pullRequestPresentation";
import { useSidebarRowSubscriptionLease } from "../Sidebar.logic";

const NOTE =
  "inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground tabular-nums";

/** Natron: what a thread works on or left behind, beside its title. */
export function ThreadWork(props: { readonly thread: EnvironmentThreadShell }) {
  const { thread } = props;
  return (
    <>
      <PullRequestOrIssue thread={thread} />
      {/* A shared checkout's changes can be anyone's, and a working agent is still making them. */}
      {thread.worktreePath !== null && !WORKING.has(resolveThreadListStatus(thread)) ? (
        <Uncommitted environmentId={thread.environmentId} cwd={thread.worktreePath} />
      ) : null}
    </>
  );
}

/** Says that the thread's own folder holds work no commit has. Reads git only while on screen. */
function Uncommitted(props: { readonly environmentId: EnvironmentId; readonly cwd: string }) {
  const { leaseLiveStatus, rowRef } = useSidebarRowSubscriptionLease(false);
  const ref = useStableCallback((node: HTMLSpanElement | null) =>
    rowRef(node?.parentElement ?? null),
  );
  // ponytail: commits that were never pushed don't show; that needs a remote read per row.
  const status = useEnvironmentQuery(
    leaseLiveStatus
      ? vcsEnvironment.status({
          environmentId: props.environmentId,
          input: { cwd: props.cwd, includeRemote: false },
        })
      : null,
  );
  return (
    <span ref={ref} className="contents">
      {status.data?.hasWorkingTreeChanges ? (
        <span className={NOTE}>
          <FilePenIcon aria-hidden className="size-3.5" />
          <span className="max-sm:sr-only">
            <T context="a finished thread whose changes are in no commit yet">Not committed</T>
          </span>
        </span>
      ) : null}
    </span>
  );
}

function PullRequestOrIssue(props: { readonly thread: EnvironmentThreadShell }) {
  const pullRequest = resolveThreadCurrentPullRequestLink(props.thread.pullRequests);
  const issue = props.thread.issues?.at(-1);
  if (pullRequest === null && issue === undefined) return null;
  return (
    <span className={NOTE}>
      {pullRequest !== null ? (
        <>
          <PullRequestStateGlyph
            state={pullRequest.snapshot?.state ?? "open"}
            isDraft={pullRequest.snapshot?.isDraft ?? false}
            className="size-3.5"
          />
          {pullRequestNumber(pullRequest.number, pullRequest.url)}
        </>
      ) : (
        <>
          <CircleDotIcon aria-hidden className="size-3.5" />
          {issue?.displayKey}
        </>
      )}
    </span>
  );
}
