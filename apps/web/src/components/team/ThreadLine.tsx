import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { ThreadPullRequestLink } from "@t3tools/contracts";
import { pullRequestNumber } from "@t3tools/shared/pullRequestNumber";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { CalendarClockIcon } from "lucide-react";
import type { ReactNode } from "react";

import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { LastReply } from "~/components/team/LastReply";
import { ThreadWork } from "~/components/team/ThreadWork";
import { cn } from "~/lib/utils";
import type { InboxPullRequest } from "~/state/inbox";

const ROW =
  "flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** A thread, linked: with a mark, or indented under its person, where it takes one line unless `narrow`. */
export function ThreadLine(props: {
  readonly thread: EnvironmentThreadShell;
  readonly place: string;
  readonly mark?: ReactNode;
  /** What a colleague wants of this person. It counts more here than what the agent does. */
  readonly message?: string | undefined;
  /** For the Inbox and Team: the title gets the width, and the status sits below it. */
  readonly narrow?: boolean;
}) {
  const gt = useGT();
  const { thread, mark, narrow = false } = props;
  const done =
    thread.latestRun?.status === "completed" && resolveThreadListStatus(thread) === "ready";
  // Under a person, "Done" tells what they did last from what still runs.
  const status = narrow && done && mark !== undefined ? null : runStatusPresentation(gt, thread);
  const oneLine = mark === undefined && !narrow;
  const work = (
    <>
      <ThreadWork thread={thread} />
      {status ? (
        <span className={cn("shrink-0 text-xs font-medium", status.className)}>{status.label}</span>
      ) : null}
    </>
  );
  return (
    <Link
      to="/$environmentId/$threadId"
      params={{ environmentId: thread.environmentId, threadId: thread.id }}
      className={cn(ROW, mark === undefined && "py-1.5 ps-12")}
    >
      {mark}
      <span className={cn("flex min-w-0 flex-1", oneLine ? "items-baseline gap-2" : "flex-col")}>
        <span className={cn("text-sm", narrow ? "line-clamp-2 wrap-anywhere" : "truncate")}>
          {thread.title}
        </span>
        <span
          className={cn(
            "group/line flex min-w-0 gap-2 text-xs text-muted-foreground",
            oneLine && "max-w-1/2 shrink-0 max-sm:hidden",
            props.message !== undefined && "hidden",
          )}
        >
          {narrow && props.message === undefined ? work : null}
          <span
            className={cn(
              "max-w-full truncate",
              // A long project name leaves room for what the agent said.
              narrow
                ? "min-w-0 group-has-[[data-last-reply]:not(:empty)]/line:max-w-2/5 group-has-[[data-last-reply]:not(:empty)]/line:shrink-0"
                : "shrink-0",
            )}
          >
            {props.place}
          </span>
          {mark === undefined ? null : <LastReply thread={thread} />}
        </span>
        {props.message === undefined ? null : (
          <span className="line-clamp-2 text-xs text-muted-foreground">{props.message}</span>
        )}
      </span>
      {props.message !== undefined ? null : (
        <>
          {narrow ? null : work}
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
          </span>
        </>
      )}
    </Link>
  );
}

/** Where N5 shows a thread's pull request, for a `Link`. */
export const pullRequestPage = (thread: EnvironmentThreadShell, link: ThreadPullRequestLink) => ({
  to: "/pull-requests" as const,
  search: {
    involvement: "all" as const,
    state: "open" as const,
    repository: link.repository,
    number: link.number,
    selectedHost: link.host,
    selectedProjectId: thread.projectId,
    selectedEnvironmentId: thread.environmentId,
  },
});

/** A pull request that waits for a person, linked to its page. */
export function PullRequestLine(props: {
  readonly entry: InboxPullRequest;
  /** Who or what asked for it, in words, when the mark doesn't say. */
  readonly by: string | null;
  readonly mark: ReactNode;
}) {
  const { thread, link, turn } = props.entry;
  const name = `${link.repository.split("/").at(-1)} ${pullRequestNumber(link.number, link.url)}`;
  return (
    <Link {...pullRequestPage(thread, link)} className={ROW}>
      {props.mark}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-sm wrap-anywhere">
          {link.snapshot?.title ?? thread.title}
        </span>
        {/* Below the title, which needs the width to say what it is about. */}
        <span className="flex min-w-0 gap-2 text-xs text-muted-foreground">
          <span
            className={cn("shrink-0 font-medium", turn === "merge" && "text-success-foreground")}
          >
            {turn === "merge" ? (
              <T>Ready to merge</T>
            ) : turn === "review" ? (
              <T>Review required</T>
            ) : (
              <T>No checks</T>
            )}
          </span>
          <span className="truncate">{props.by === null ? name : `${name} · ${props.by}`}</span>
        </span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        <RelativeTimeLabel timestamp={link.snapshot?.updatedAt ?? link.linkedAt} />
      </span>
    </Link>
  );
}

function IconMark(props: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&>svg]:size-3.5",
        props.className,
      )}
    >
      {props.children}
    </span>
  );
}

export const ScheduleMark = () => (
  <IconMark>
    <CalendarClockIcon />
  </IconMark>
);

/** Something other than a thread that needs a hand, linked to the page where to fix it. */
export function AttentionLine(props: {
  readonly to: "/boxes" | "/connectors" | "/usage";
  readonly icon: ReactNode;
  readonly title: string;
  readonly detail: string;
}) {
  return (
    <Link to={props.to} className={cn(ROW, "min-w-0 flex-1")}>
      <IconMark className="text-warning-foreground">{props.icon}</IconMark>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{props.title}</span>
        <span className="truncate text-xs text-muted-foreground">{props.detail}</span>
      </span>
    </Link>
  );
}
