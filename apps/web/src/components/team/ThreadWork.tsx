import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadCurrentPullRequestLink } from "@t3tools/client-runtime/thread-pull-requests";
import { CircleDotIcon } from "lucide-react";

import { PullRequestStateGlyph } from "../pullRequest/pullRequestPresentation";

/** Natron: the pull request a thread works on, or else its issue, beside the thread's title. */
export function ThreadWork(props: { readonly thread: EnvironmentThreadShell }) {
  const pullRequest = resolveThreadCurrentPullRequestLink(props.thread.pullRequests);
  const issue = props.thread.issues?.at(-1);
  if (pullRequest === null && issue === undefined) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
      {pullRequest !== null ? (
        <>
          <PullRequestStateGlyph
            state={pullRequest.snapshot?.state ?? "open"}
            isDraft={pullRequest.snapshot?.isDraft ?? false}
            className="size-3.5"
          />
          #{pullRequest.number}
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
