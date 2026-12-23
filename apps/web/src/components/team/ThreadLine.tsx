import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarClockIcon } from "lucide-react";
import type { ReactNode } from "react";

import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { LastReply } from "~/components/team/LastReply";
import { ThreadWork } from "~/components/team/ThreadWork";
import { cn } from "~/lib/utils";

const ROW =
  "flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** A thread, linked: two lines with a mark, or one line indented under its person. */
export function ThreadLine(props: {
  readonly thread: EnvironmentThreadShell;
  readonly place: string;
  readonly mark?: ReactNode;
  /** What a colleague wants of this person. It counts more here than what the agent does. */
  readonly message?: string | undefined;
}) {
  const gt = useGT();
  const { thread, mark } = props;
  const status = runStatusPresentation(gt, thread);
  return (
    <Link
      to="/$environmentId/$threadId"
      params={{ environmentId: thread.environmentId, threadId: thread.id }}
      className={cn(ROW, mark === undefined && "py-1.5 ps-12")}
    >
      {mark}
      <span
        className={cn(
          "flex min-w-0 flex-1",
          mark === undefined ? "items-baseline gap-2" : "flex-col",
        )}
      >
        <span className="truncate text-sm">{thread.title}</span>
        <span
          className={cn(
            "flex min-w-0 gap-2 text-xs text-muted-foreground",
            mark === undefined && "max-w-1/2 shrink-0 max-sm:hidden",
            props.message !== undefined && "hidden",
          )}
        >
          <span className="max-w-full shrink-0 truncate">{props.place}</span>
          {mark === undefined ? null : <LastReply thread={thread} />}
        </span>
        {props.message === undefined ? null : (
          <span className="line-clamp-2 text-xs text-muted-foreground">{props.message}</span>
        )}
      </span>
      {props.message !== undefined ? null : (
        <>
          <ThreadWork thread={thread} />
          {status ? (
            <span className={cn("shrink-0 text-xs font-medium", status.className)}>
              {status.label}
            </span>
          ) : null}
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
          </span>
        </>
      )}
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
