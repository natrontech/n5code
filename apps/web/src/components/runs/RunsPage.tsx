import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { Link } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { T, useGT } from "gt-react";
import { BotIcon, CalendarClockIcon, HistoryIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { PageEmptyState } from "~/components/PageEmptyState";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import {
  RelativeTimeLabel,
  resolveThreadStatusPresentation,
} from "~/components/sidebar/SidebarThreadRow";
import { PersonMark } from "~/components/team/TeamPage";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Button } from "~/components/ui/button";
import { SidebarInset } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import {
  useAllEnvironmentShellsBootstrapped,
  useProjects,
  useQuietThreadShells,
} from "~/state/entities";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { useEnvironments } from "~/state/environments";
import { serverEnvironment } from "~/state/server";
import { useOwnSessionIds } from "~/state/session";

const scheduledTasksAtom = environmentAtomList("web-runs-scheduled-tasks", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

const RUNS_FILTERS = ["everyone", "mine", "schedules"] as const;
type RunsFilter = (typeof RUNS_FILTERS)[number];

const PAGE_SIZE = 50;

type Gt = ReturnType<typeof useGT>;

interface Run {
  readonly thread: EnvironmentThreadShell;
  readonly at: string | null;
  readonly atMs: number;
  /** The scheduled task's title when the thread is the one a task keeps sending to. */
  readonly schedule: string | null;
  readonly project: string | null;
  readonly environment: string | null;
}

const runKey = (environmentId: string, id: string) => `${environmentId}\n${id}`;

/** Every thread an agent ran, on every environment this client knows, newest activity first. */
export function RunsPage() {
  const gt = useGT();
  const [filter, setFilter] = useState<RunsFilter>("everyone");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { environments } = useEnvironments();
  const connectedIds = environments.flatMap((environment) =>
    environment.connection.phase === "connected" && environment.serverConfig !== null
      ? [environment.environmentId]
      : [],
  );
  const taskResults = useAtomValue(scheduledTasksAtom(environmentIdsKey(connectedIds)));
  const ownSessionIds = useOwnSessionIds(
    environments.map((environment) => environment.environmentId),
  );
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const bootstrapped = useAllEnvironmentShellsBootstrapped();

  // ponytail: only tasks that keep one thread (continue, fresh_session) name it. A new_thread
  // task's threads don't record the task, so they show under no person until the shell carries it.
  const scheduleByThread = new Map<string, string>();
  connectedIds.forEach((environmentId, index) => {
    const result = taskResults[index];
    const tasks =
      result === undefined ? [] : (AsyncResult.getOrElse(result, () => null)?.tasks ?? []);
    for (const task of tasks) {
      if (task.threadId !== null) {
        scheduleByThread.set(runKey(environmentId, task.threadId), task.title);
      }
    }
  });
  const environmentLabels = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const projectTitles = new Map(
    projects.map((project) => [runKey(project.environmentId, project.id), project.title]),
  );

  const runs: Run[] = threads
    .flatMap((thread) => {
      // A thread that never started a run is a draft, not a run.
      if (thread.deletedAt !== null || (thread.latestRun === null && thread.runtime === null)) {
        return [];
      }
      const at = resolveThreadActivityTimestamp(thread);
      return [
        {
          thread,
          at,
          atMs: at === null ? 0 : Date.parse(at),
          schedule: scheduleByThread.get(runKey(thread.environmentId, thread.id)) ?? null,
          project: projectTitles.get(runKey(thread.environmentId, thread.projectId)) ?? null,
          environment: environmentLabels.get(thread.environmentId) ?? null,
        },
      ];
    })
    .sort((left, right) => right.atMs - left.atMs);
  const visible = runs.filter((run) =>
    filter === "mine"
      ? run.thread.createdByClient != null &&
        ownSessionIds.has(run.thread.createdByClient.sessionId)
      : filter === "schedules"
        ? run.schedule !== null
        : true,
  );
  const shown = visible.slice(0, limit);
  const loading = !bootstrapped && runs.length === 0;

  return (
    <SidebarInset
      {...workspaceAreaProps("runs", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Runs breadcrumb`}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">
                <T context="page title: every agent run">Runs</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div
            className="ms-auto flex items-center gap-1 [-webkit-app-region:no-drag]"
            data-workspace-titlebar-controls
          >
            <ToggleGroup
              aria-label={gt`Whose runs to show`}
              variant="segmented"
              value={[filter]}
              onValueChange={(next) => {
                const selected = RUNS_FILTERS.find((option) => option === next[0]);
                if (selected) setFilter(selected);
              }}
            >
              <Toggle value="everyone">
                <T context="runs filter: runs started by anyone">Everyone</T>
              </Toggle>
              <Toggle value="mine">
                <T context="runs filter: runs started from this client">Mine</T>
              </Toggle>
              <Toggle value="schedules">
                <T context="runs filter: runs started by a scheduled task">Schedules</T>
              </Toggle>
            </ToggleGroup>
          </div>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-4">
            <p className="px-3 text-sm text-muted-foreground">
              <T>Every agent run, started by a person or a schedule.</T>
            </p>
            {loading ? (
              <RunsSkeleton />
            ) : visible.length === 0 ? (
              <RunsEmpty filter={filter} onShowEveryone={() => setFilter("everyone")} />
            ) : (
              <SettingsGroup className="overflow-hidden">
                <Table className="min-w-180 table-fixed" aria-label={gt`Runs`}>
                  <colgroup>
                    <col className="w-28" />
                    <col />
                    <col className="w-52" />
                    <col className="w-36" />
                    <col className="w-24" />
                  </colgroup>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-3 text-muted-foreground">
                        <T>Status</T>
                      </TableHead>
                      <TableHead className="px-3 text-muted-foreground">
                        <T context="runs table column: the thread and its project">Run</T>
                      </TableHead>
                      <TableHead className="px-3 text-muted-foreground">
                        <T>Started by</T>
                      </TableHead>
                      <TableHead className="px-3 text-muted-foreground">
                        <T>Environment</T>
                      </TableHead>
                      <TableHead className="px-3 text-muted-foreground">
                        <T context="runs table column: time of the latest activity">When</T>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((run) => (
                      <RunRow key={runKey(run.thread.environmentId, run.thread.id)} run={run} />
                    ))}
                  </TableBody>
                </Table>
              </SettingsGroup>
            )}
            {visible.length > shown.length ? (
              <div className="flex items-center gap-3 px-3">
                <span className="me-auto text-xs text-muted-foreground">
                  {gt`${{ shown: shown.length }} of ${{ total: visible.length }} runs`}
                </span>
                <Button size="sm" variant="outline" onClick={() => setLimit(limit + PAGE_SIZE)}>
                  <T>Show more</T>
                </Button>
              </div>
            ) : null}
            <p className="px-3 text-xs text-muted-foreground">
              <T>
                A run shows its scheduled task when the task keeps one thread. Runs of tasks that
                start a new thread each time, and threads from before people were recorded, show no
                person. Older settled threads are not listed.
              </T>
            </p>
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function RunRow(props: { readonly run: Run }) {
  const gt = useGT();
  const { thread, at, schedule, project, environment } = props.run;
  const status = runStatusPresentation(gt, thread, resolveThreadListStatus(thread));
  const by = startedBy(gt, thread, schedule);
  return (
    <TableRow>
      <TableCell className="px-3">
        {status ? (
          <span className={cn("text-xs font-medium", status.className)}>{status.label}</span>
        ) : null}
      </TableCell>
      <TableCell className="px-3">
        <Link
          to="/$environmentId/$threadId"
          params={{ environmentId: thread.environmentId, threadId: thread.id }}
          className="block truncate rounded-sm text-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {thread.title}
        </Link>
        <span className="block truncate text-muted-foreground">{project}</span>
      </TableCell>
      <TableCell className="px-3">
        <span className="flex min-w-0 items-center gap-2">
          {by.mark}
          <span className={cn("truncate", by.muted && "text-muted-foreground")}>{by.text}</span>
        </span>
      </TableCell>
      <TableCell className="px-3">
        <span className="block truncate">{environment}</span>
      </TableCell>
      <TableCell className="px-3 text-muted-foreground tabular-nums">
        <RelativeTimeLabel timestamp={at} />
      </TableCell>
    </TableRow>
  );
}

/** The sidebar's status words, plus Done and Stopped for every finished run, read or not. */
function runStatusPresentation(gt: Gt, thread: EnvironmentThreadShell, status: ThreadListStatus) {
  if (status === "connecting") return { label: gt`Connecting`, className: "text-muted-foreground" };
  if (status === "reconnecting") {
    return { label: gt`Reconnecting`, className: "text-muted-foreground" };
  }
  if (status === "offline") return { label: gt`Offline`, className: "text-muted-foreground" };
  const latest = thread.latestRun?.status;
  return (
    resolveThreadStatusPresentation(gt, {
      status,
      goal: thread.goal?.status === "active",
      woke: false,
      unread: latest === "completed",
    }) ??
    (latest === "interrupted" || latest === "cancelled"
      ? { label: gt`Stopped`, className: "text-muted-foreground" }
      : null)
  );
}

function startedBy(gt: Gt, thread: EnvironmentThreadShell, schedule: string | null) {
  if (schedule !== null) {
    return {
      mark: (
        <IconMark>
          <CalendarClockIcon />
        </IconMark>
      ),
      text: gt`Schedule: ${{ name: schedule }}`,
      muted: false,
    };
  }
  const client = thread.createdByClient;
  if (client) {
    return {
      mark: <PersonMark label={client.label} />,
      text: client.label === "" ? gt`Unnamed client` : client.label,
      muted: false,
    };
  }
  if (thread.source.createdBy === "agent") {
    return {
      mark: (
        <IconMark>
          <BotIcon />
        </IconMark>
      ),
      text: gt({ context: "who started a run: an AI agent" })`Agent`,
      muted: true,
    };
  }
  return { mark: <PersonMark label="" />, text: gt`No person recorded`, muted: true };
}

function IconMark(props: { readonly children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&>svg]:size-3.5"
    >
      {props.children}
    </span>
  );
}

const SKELETON_ROWS = [0, 1, 2, 3, 4] as const;

function RunsSkeleton() {
  const gt = useGT();
  return (
    <SettingsGroup role="status" aria-label={gt`Loading`}>
      {SKELETON_ROWS.map((row) => (
        <div key={row} aria-hidden className="flex items-center gap-4 px-3 py-3.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 flex-1" />
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </SettingsGroup>
  );
}

function RunsEmpty(props: { readonly filter: RunsFilter; readonly onShowEveryone: () => void }) {
  const gt = useGT();
  const copy =
    props.filter === "mine"
      ? {
          title: gt`No runs started here`,
          description: gt`Threads started from this client show up here. Another device counts as someone else.`,
        }
      : props.filter === "schedules"
        ? {
            title: gt`No scheduled runs`,
            description: gt`Scheduled tasks that keep one thread show their runs here.`,
          }
        : {
            title: gt`No runs yet`,
            description: gt`Threads that people and scheduled tasks start show up here.`,
          };
  return (
    <PageEmptyState
      className="py-12"
      icon={<HistoryIcon />}
      title={copy.title}
      description={copy.description}
    >
      {props.filter === "everyone" ? null : (
        <Button size="sm" variant="outline" onClick={props.onShowEveryone}>
          <T>Show everyone's runs</T>
        </Button>
      )}
    </PageEmptyState>
  );
}
