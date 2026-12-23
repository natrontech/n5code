import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { formatWorkingDurationLabel } from "@t3tools/client-runtime/state/models";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { Link } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { BotIcon, CalendarClockIcon, HistoryIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { PageEmptyState } from "~/components/PageEmptyState";
import { runStatusPresentation } from "~/components/runs/runStatus";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { PeopleFilter } from "~/components/team/PeopleFilter";
import { LastReply } from "~/components/team/LastReply";
import { PersonMark } from "~/components/team/PersonMark";
import { ThreadWork } from "~/components/team/ThreadWork";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { PageMark } from "~/components/PageMark";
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
import { isElectron } from "~/env";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import {
  useAllEnvironmentShellsBootstrapped,
  useProjects,
  useQuietThreadShells,
} from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import {
  countThreads,
  NEEDS_PERSON,
  ownerPerson,
  threadKey,
  threadSchedule,
  useOwnerThreads,
  useStarterName,
  useOwnPerson,
  useScheduleByThread,
  useScheduleMaker,
  WORKING,
} from "~/state/n5";
import { useOlderSettledShelf, useOlderSettledShelfGrowth } from "~/state/olderSettledShelf";

type RunsStatus = "working" | "needsPerson" | "failed";

function hasRunsStatus(thread: EnvironmentThreadShell, wanted: RunsStatus) {
  const status = resolveThreadListStatus(thread);
  if (wanted === "failed") return status === "failed";
  return (wanted === "working" ? WORKING : NEEDS_PERSON).has(status);
}

const PAGE_SIZE = 50;

type Gt = ReturnType<typeof useGT>;

interface Run {
  readonly thread: EnvironmentThreadShell;
  readonly at: string | null;
  readonly atMs: number;
  /** The scheduled task's title when a task started the thread or keeps sending to it. */
  readonly schedule: string | null;
  /** Who started it or made its schedule; empty when nobody with a name is recorded. */
  readonly starter: string;
  readonly project: string | null;
  readonly environment: string | null;
}

/** Every thread an agent ran, on every environment this client knows, newest activity first. */
export function RunsPage() {
  const gt = useGT();
  const [filter, setFilter] = useState("everyone");
  const [status, setStatus] = useState<RunsStatus | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  /** How many settled runs to have loaded; 0 until someone asks for older ones. */
  const [olderWanted, setOlderWanted] = useState(0);
  const { environments } = useEnvironments();
  const scheduleByThread = useScheduleByThread();
  const isOwnerThread = useOwnerThreads(filter);
  const starterName = useStarterName();
  const scheduleMaker = useScheduleMaker();
  const ownPerson = useOwnPerson();
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const bootstrapped = useAllEnvironmentShellsBootstrapped();

  const environmentLabels = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const projectTitles = new Map(
    projects.map((project) => [threadKey(project.environmentId, project.id), project.title]),
  );

  const runs: Run[] = threads
    .flatMap((thread) => {
      // A thread that never started a run is a draft, not a run.
      if (thread.deletedAt !== null || (thread.latestRun === null && thread.runtime === null)) {
        return [];
      }
      const at = resolveThreadActivityTimestamp(thread);
      const schedule = threadSchedule(thread, scheduleByThread);
      return [
        {
          thread,
          at,
          atMs: at === null ? 0 : Date.parse(at),
          schedule,
          starter: schedule === null ? starterName(thread) : scheduleMaker(thread),
          project: projectTitles.get(threadKey(thread.environmentId, thread.projectId)) ?? null,
          environment: environmentLabels.get(thread.environmentId) ?? null,
        },
      ];
    })
    .sort((left, right) => right.atMs - left.atMs);
  const person = filter === "mine" ? ownPerson : ownerPerson(filter);
  const chosen = runs.filter(
    (run) => isOwnerThread(run.thread) || (run.starter !== "" && run.starter === person),
  );
  const visible =
    status === null ? chosen : chosen.filter((run) => hasRunsStatus(run.thread, status));
  const shown = visible.slice(0, limit);
  // Clients hold only the newest settled threads; older ones load in pages, as in the sidebar.
  const older = useOlderSettledShelf({
    scopes: environments.map(({ environmentId }) => ({ environmentId, projectIds: null })),
    expanded: olderWanted > 0,
    visibleCount: olderWanted,
  });
  const settled = threads.filter(
    (thread) => thread.settledOverride === "settled" && older.isListed(thread),
  );
  const olderFailed = useOlderSettledShelfGrowth(older, settled);
  const unloaded = older.unloadedCount(threads);
  // Runs settled before the oldest one loaded are missing from today's count until then.
  const loadedSinceMs =
    unloaded === 0
      ? 0
      : Math.min(...settled.map((thread) => Date.parse(thread.settledAt ?? thread.createdAt)));
  const hidden = visible.length - shown.length;
  const filtered = filter !== "everyone" || status !== null;
  const showMore = () => {
    if (older.loading) return;
    if (hidden === 0 && olderFailed) return older.retry();
    if (hidden === 0) setOlderWanted(settled.length + PAGE_SIZE);
    setLimit(limit + PAGE_SIZE);
  };
  const loading = !bootstrapped && runs.length === 0;
  const showBox = environments.length > 1;

  return (
    <SidebarInset
      {...workspaceAreaProps("runs", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Runs breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="runs" />
              <h1 className="truncate">
                <T context="page title: every agent run">Runs</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div
            className="ms-auto flex items-center gap-1 [-webkit-app-region:no-drag]"
            data-workspace-titlebar-controls
          >
            <PeopleFilter label={gt`Whose runs to show`} value={filter} onChange={setFilter} />
          </div>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-4">
            <p className="px-3 text-sm text-muted-foreground">
              <T>Every agent run, started by a person or a schedule.</T>
            </p>
            {loading ? null : (
              <RunStats
                runs={chosen}
                loadedSinceMs={loadedSinceMs}
                status={status}
                onStatusChange={setStatus}
              />
            )}
            {loading ? (
              <RunsSkeleton />
            ) : visible.length === 0 ? (
              <RunsEmpty
                filter={status === null ? filter : "status"}
                onShowAll={() => {
                  setFilter("everyone");
                  setStatus(null);
                }}
              />
            ) : (
              <SettingsGroup className="@container overflow-hidden">
                {/* The page's own width counts, not the window's: rail and threads take their share.
                    The narrowest keeps status, thread, the owner's mark and the time. */}
                <Table className="table-fixed" aria-label={gt`Runs`}>
                  <colgroup>
                    <col className="w-20 @2xl:w-28" />
                    <col />
                    <col className="w-10 @md:w-40 @2xl:w-52" />
                    {showBox ? <col className="w-36 @max-2xl:hidden" /> : null}
                    <col className="w-20 @max-2xl:hidden" />
                    <col className="w-16 @2xl:w-20" />
                  </colgroup>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <T>Status</T>
                      </TableHead>
                      <TableHead>
                        <T context="runs table column: the thread and its project">Run</T>
                      </TableHead>
                      <TableHead>
                        <span className="@max-md:sr-only">
                          <T context="runs table column: whose run it is">Owner</T>
                        </span>
                      </TableHead>
                      {showBox ? (
                        <TableHead className="@max-2xl:hidden">
                          <T context="runs table column: the machine it runs on">Box</T>
                        </TableHead>
                      ) : null}
                      <TableHead className="@max-2xl:hidden">
                        <T context="runs table column: how long the run took">Took</T>
                      </TableHead>
                      <TableHead>
                        <span className="block text-end">
                          <T context="runs table column: time of the latest activity">When</T>
                        </span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((run) => (
                      <RunRow
                        key={threadKey(run.thread.environmentId, run.thread.id)}
                        run={run}
                        showBox={showBox}
                      />
                    ))}
                  </TableBody>
                </Table>
              </SettingsGroup>
            )}
            {!loading && hidden + unloaded > 0 ? (
              <div className="flex items-center gap-3 px-3">
                <span className="me-auto text-xs text-muted-foreground">
                  {hidden === 0 && filtered
                    ? gt`Older runs not searched yet: ${{ count: unloaded }}`
                    : gt`${{ shown: shown.length }} of ${{ total: visible.length + (filtered ? 0 : unloaded) }} runs`}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-disabled={older.loading}
                  onClick={showMore}
                >
                  {older.loading
                    ? gt`Loading`
                    : hidden === 0 && olderFailed
                      ? gt`Could not load older threads. Retry`
                      : gt`Show more`}
                </Button>
              </div>
            ) : null}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

/** The tick is a UTC minute without its zone; midnight is local. */
const startOfLocalDay = (utcMinute: string) => new Date(`${utcMinute}Z`).setHours(0, 0, 0, 0);

/** Today's runs, what is working, what waits on a person, and a way to the newest failure. */
function RunStats(props: {
  readonly runs: ReadonlyArray<Run>;
  readonly loadedSinceMs: number;
  readonly status: RunsStatus | null;
  readonly onStatusChange: (status: RunsStatus | null) => void;
}) {
  const gt = useGT();
  const startOfDay = startOfLocalDay(useNowMinute());
  const today = props.runs.filter((run) => run.atMs >= startOfDay).length;
  const counts = countThreads(props.runs.map((run) => run.thread));
  const newestFailed = props.runs.find((run) => hasRunsStatus(run.thread, "failed"));
  const toggle = (status: RunsStatus) => () =>
    props.onStatusChange(props.status === status ? null : status);
  return (
    <>
      {newestFailed ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm"
        >
          <span className="min-w-0 flex-1 truncate">
            {gt`${{ count: counts.failed }} failed. Newest: ${{ title: newestFailed.thread.title }}`}
          </span>
          <Link
            to="/$environmentId/$threadId"
            params={{
              environmentId: newestFailed.thread.environmentId,
              threadId: newestFailed.thread.id,
            }}
            className="shrink-0 rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {gt`Open`}
          </Link>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <RunStat label={gt`Today`} value={props.loadedSinceMs > startOfDay ? `${today}+` : today} />
        <RunStat
          label={gt`Working`}
          value={counts.working}
          pressed={props.status === "working"}
          onPress={toggle("working")}
        />
        <RunStat
          label={gt`Needs a person`}
          value={counts.needsPerson}
          className={counts.needsPerson > 0 ? "text-warning-foreground" : undefined}
          pressed={props.status === "needsPerson"}
          onPress={toggle("needsPerson")}
        />
        <RunStat
          label={gt`Failed`}
          value={counts.failed}
          className={counts.failed > 0 ? "text-destructive" : undefined}
          pressed={props.status === "failed"}
          onPress={toggle("failed")}
        />
      </div>
    </>
  );
}

/** One number. With `onPress` it also filters the table to those runs. */
function RunStat(props: {
  readonly label: string;
  readonly value: number | string;
  readonly className?: string | undefined;
  readonly pressed?: boolean;
  readonly onPress?: () => void;
}) {
  const content = (
    <>
      <span className="text-xs text-muted-foreground">{props.label}</span>
      <span className={cn("text-lg font-medium tabular-nums", props.className)}>{props.value}</span>
    </>
  );
  return (
    <SettingsGroup divided={false}>
      {props.onPress ? (
        <button
          type="button"
          aria-pressed={props.pressed}
          onClick={props.onPress}
          className="flex w-full cursor-pointer flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-accent"
        >
          {content}
        </button>
      ) : (
        <div className="flex flex-col gap-0.5 px-3 py-2.5">{content}</div>
      )}
    </SettingsGroup>
  );
}

function runDurationMs(thread: EnvironmentThreadShell): number | null {
  const run = thread.latestRun;
  if (!run?.startedAt || !run.completedAt) return null;
  return Date.parse(run.completedAt) - Date.parse(run.startedAt);
}

function RunRow(props: { readonly run: Run; readonly showBox: boolean }) {
  const gt = useGT();
  const { thread, at, project, environment } = props.run;
  const m = useMessages();
  const status = runStatusPresentation(gt, thread);
  const took = runDurationMs(thread);
  const by = startedBy(gt, props.run);
  return (
    <TableRow className="relative">
      <TableCell>
        {status ? (
          <span className={cn("text-xs font-medium", status.className)}>{status.label}</span>
        ) : null}
      </TableCell>
      <TableCell>
        <Link
          to="/$environmentId/$threadId"
          params={{ environmentId: thread.environmentId, threadId: thread.id }}
          // The link covers its row, so the whole row opens the thread.
          className="block truncate text-sm font-medium text-foreground outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          {thread.title}
        </Link>
        <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <span className="max-w-1/2 shrink-0 truncate">{project}</span>
          <ThreadWork thread={thread} />
          <LastReply thread={thread} />
        </span>
      </TableCell>
      <TableCell>
        <span className="flex min-w-0 items-center gap-2">
          {by.mark}
          <span className={cn("truncate @max-md:sr-only", by.muted && "text-muted-foreground")}>
            {by.text}
          </span>
        </span>
      </TableCell>
      {props.showBox ? (
        <TableCell className="@max-2xl:hidden">
          <span className="block truncate">{environment}</span>
        </TableCell>
      ) : null}
      <TableCell className="@max-2xl:hidden">
        <span className="text-muted-foreground tabular-nums">
          {took === null ? null : formatWorkingDurationLabel(took, m)}
        </span>
      </TableCell>
      <TableCell>
        <span className="block text-end text-muted-foreground tabular-nums">
          <RelativeTimeLabel timestamp={at} />
        </span>
      </TableCell>
    </TableRow>
  );
}

function startedBy(gt: Gt, { thread, schedule, starter }: Run) {
  if (schedule !== null) {
    return {
      mark: (
        <IconMark>
          <CalendarClockIcon />
        </IconMark>
      ),
      // Its runs carry the schedule's name already, unless it writes to a thread of its own.
      text: starter || (schedule === thread.title ? gt`Schedule` : schedule),
      muted: starter === "",
    };
  }
  const client = thread.createdByClient;
  if (client) {
    return {
      mark: <PersonMark label={starter} />,
      text: starter || client.label || gt`Device without a name`,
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

function RunsEmpty(props: {
  /** The chosen owner, or "status" when a status hides the rest. */
  readonly filter: string;
  readonly onShowAll: () => void;
}) {
  const gt = useGT();
  const copy =
    props.filter === "mine"
      ? {
          title: gt`No runs of yours yet`,
          description: gt`Runs you start show up here. Over SSH, a box knows you on every device.`,
        }
      : props.filter === "scheduled"
        ? {
            title: gt`No scheduled runs`,
            description: gt`Runs that scheduled tasks start show up here.`,
          }
        : props.filter !== "everyone"
          ? {
              title: gt`No runs like that`,
              description:
                props.filter === "status"
                  ? gt`No run has this status right now.`
                  : gt`${{ person: ownerPerson(props.filter) ?? "" }} has not run anything lately.`,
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
        <Button size="sm" variant="outline" onClick={props.onShowAll}>
          <T>Show all runs</T>
        </Button>
      )}
    </PageEmptyState>
  );
}
