import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { formatWorkingDurationLabel } from "@t3tools/client-runtime/state/models";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { T, useGT, useLocale, useMessages } from "gt-react";
import { BotIcon, CalendarClockIcon, FolderIcon, HistoryIcon, SearchIcon } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";

import { PageEmptyState } from "~/components/PageEmptyState";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { daysAgo, groupByDay } from "~/components/runs/historyDays";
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
import { InputGroup, InputGroupAddon, InputGroupInput } from "~/components/ui/input-group";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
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
  currentStatus,
  NEEDS_PERSON,
  ownerPerson,
  threadKey,
  threadSchedule,
  useOwnerThreads,
  useStarterName,
  useScheduleByThread,
  WORKING,
} from "~/state/n5";
import { useOlderSettledShelf, useOlderSettledShelfGrowth } from "~/state/olderSettledShelf";

export interface RunsSearch {
  /** A project's id. The same project on two boxes has two. */
  readonly project?: string | undefined;
  readonly q?: string | undefined;
}

type RunsStatus = "working" | "needsPerson" | "failed";

/** A schedule's run that ended midway: the rows runStatusPresentation shows as a yellow Stopped. */
function wasCutOff({ latestRun, createdByClient }: EnvironmentThreadShell) {
  return (
    (latestRun?.status === "interrupted" || latestRun?.status === "cancelled") &&
    scheduledTaskIdOfOrigin(createdByClient) !== null
  );
}

function hasRunsStatus(thread: EnvironmentThreadShell, wanted: RunsStatus) {
  // Every failure is a run to find again, also a settled one.
  if (wanted === "failed") return resolveThreadListStatus(thread) === "failed" || wasCutOff(thread);
  const status = currentStatus(thread);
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
  readonly project: EnvironmentProject | null;
  readonly projectTitle: string;
  readonly environment: string | null;
}

/** Every thread an agent ran, on every environment this client knows, newest activity first. */
export function RunsPage(props: {
  readonly search: RunsSearch;
  readonly onSearchChange: (search: RunsSearch) => void;
}) {
  const gt = useGT();
  const { search, onSearchChange } = props;
  const [filter, setFilter] = useState("everyone");
  const [status, setStatus] = useState<RunsStatus | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  /** How many settled runs to have loaded; 0 until someone asks for older ones. */
  const [olderWanted, setOlderWanted] = useState(0);
  const { environments } = useEnvironments();
  const scheduleByThread = useScheduleByThread();
  const isOwnerThread = useOwnerThreads(filter);
  const starterName = useStarterName();
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const bootstrapped = useAllEnvironmentShellsBootstrapped();

  const environmentLabels = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const projectByKey = new Map(
    projects.map((project) => [threadKey(project.environmentId, project.id), project]),
  );
  const titleOf = (project: EnvironmentProject | null | undefined) =>
    project?.isScratch ? gt`No project` : (project?.title ?? "");
  const chosenProject = projects.find((project) => project.id === search.project);
  const words = (search.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);

  const runs: Run[] = threads
    .flatMap((thread) => {
      // A thread that never started a run is a draft, not a run.
      if (thread.deletedAt !== null || (thread.latestRun === null && thread.runtime === null)) {
        return [];
      }
      const at = resolveThreadActivityTimestamp(thread);
      const schedule = threadSchedule(thread, scheduleByThread);
      const project = projectByKey.get(threadKey(thread.environmentId, thread.projectId)) ?? null;
      return [
        {
          thread,
          at,
          atMs: at === null ? 0 : Date.parse(at),
          schedule,
          starter: starterName(thread),
          project,
          projectTitle: titleOf(project),
          environment: environmentLabels.get(thread.environmentId) ?? null,
        },
      ];
    })
    .sort((left, right) => right.atMs - left.atMs);
  const inProject = (thread: EnvironmentThreadShell) =>
    search.project === undefined || thread.projectId === search.project;
  const chosen = runs.filter((run) => {
    if (!isOwnerThread(run.thread) || !inProject(run.thread)) return false;
    const text =
      `${run.thread.title} ${run.projectTitle} ${run.starter} ${run.schedule ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const visible =
    status === null ? chosen : chosen.filter((run) => hasRunsStatus(run.thread, status));
  const shown = visible.slice(0, limit);
  // Clients hold only the newest settled threads; older ones load in pages, as in the sidebar.
  // One project is a question about its past, so its older ones load without asking.
  const wanted = Math.max(olderWanted, chosenProject === undefined ? 0 : PAGE_SIZE);
  const older = useOlderSettledShelf({
    scopes: environments
      .filter(
        ({ environmentId }) =>
          chosenProject === undefined || environmentId === chosenProject.environmentId,
      )
      .map(({ environmentId }) => ({
        environmentId,
        projectIds: chosenProject === undefined ? null : [chosenProject.id],
      })),
    expanded: wanted > 0,
    visibleCount: wanted,
  });
  const settled = threads.filter(
    (thread) => thread.settledOverride === "settled" && inProject(thread) && older.isListed(thread),
  );
  const olderFailed = useOlderSettledShelfGrowth(older, settled);
  const unloaded = older.unloadedCount(threads.filter(inProject));
  // Runs settled before the oldest one loaded are missing from today's count until then.
  const loadedSinceMs =
    unloaded === 0
      ? 0
      : Math.min(...settled.map((thread) => Date.parse(thread.settledAt ?? thread.createdAt)));
  const hidden = visible.length - shown.length;
  const filtered = filter !== "everyone" || status !== null || words.length > 0;
  const showMore = () => {
    if (older.loading) return;
    if (hidden === 0 && olderFailed) return older.retry();
    if (hidden === 0) setOlderWanted(settled.length + PAGE_SIZE);
    setLimit(limit + PAGE_SIZE);
  };
  const loading = !bootstrapped && runs.length === 0;
  const showBox = environments.length > 1 && chosenProject === undefined;
  const today = startOfLocalDay(useNowMinute());
  const locale = useLocale();
  const dayLabel = (day: number) => {
    const ago = daysAgo(day, today);
    if (ago <= 0) return gt`Today`;
    if (ago === 1) return gt`Yesterday`;
    return new Date(day).toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      ...(new Date(day).getFullYear() === new Date(today).getFullYear() ? {} : { year: "numeric" }),
    });
  };

  return (
    <SidebarInset
      {...workspaceAreaProps("runs", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`History breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="runs" />
              <h1 className="truncate">
                <T context="page title: every agent run">History</T>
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
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="min-w-52 flex-1">
                <InputGroupAddon>
                  <SearchIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label={gt`Search the history`}
                  placeholder={gt`Search by title, project or person`}
                  value={search.q ?? ""}
                  onChange={(event) => onSearchChange({ q: event.target.value || undefined })}
                />
              </InputGroup>
              <ProjectFilter
                projects={projects}
                chosen={chosenProject}
                titleOf={titleOf}
                onChange={(project) => onSearchChange({ project })}
              />
            </div>
            {loading ? (
              <RunsSkeleton />
            ) : visible.length === 0 ? (
              <RunsEmpty
                filter={
                  status !== null
                    ? "status"
                    : words.length > 0 || search.project !== undefined
                      ? "search"
                      : filter
                }
                onShowAll={() => {
                  setFilter("everyone");
                  setStatus(null);
                  onSearchChange({ project: undefined, q: undefined });
                }}
              />
            ) : (
              <SettingsGroup className="@container overflow-hidden">
                {/* The page's own width counts, not the window's: rail and threads take their share.
                    The narrowest keeps thread, the owner's mark and the time, and puts the status
                    below the title, which needs the width. */}
                <Table className="table-fixed" aria-label={gt`History`}>
                  <colgroup>
                    <col className="w-20 @max-md:hidden @2xl:w-28" />
                    <col />
                    <col className="w-10 @md:w-40 @2xl:w-52" />
                    {showBox ? <col className="w-36 @max-2xl:hidden" /> : null}
                    <col className="w-20 @max-2xl:hidden" />
                    <col className="w-16 @2xl:w-20" />
                  </colgroup>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="@max-md:hidden">
                        <T>Status</T>
                      </TableHead>
                      <TableHead>
                        <span className="@max-md:ps-1">
                          <T context="runs table column: the thread and its project">Run</T>
                        </span>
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
                    {groupByDay(shown).map(({ day, runs: ofDay }) => (
                      <Fragment key={day}>
                        <tr className="border-b border-border/50 bg-muted/40">
                          {/* Spans the columns that every width shows; the others follow. */}
                          <TableCell colSpan={3}>
                            <span className="block text-xs font-medium text-muted-foreground">
                              {dayLabel(day)}
                            </span>
                          </TableCell>
                          <td className="@max-md:hidden" />
                          <td colSpan={showBox ? 2 : 1} className="@max-2xl:hidden" />
                        </tr>
                        {ofDay.map((run) => (
                          <RunRow
                            key={threadKey(run.thread.environmentId, run.thread.id)}
                            run={run}
                            showBox={showBox}
                          />
                        ))}
                      </Fragment>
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

/** Every project by name, with its picture. */
function ProjectFilter(props: {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly chosen: EnvironmentProject | undefined;
  readonly titleOf: (project: EnvironmentProject) => string;
  readonly onChange: (project: string | undefined) => void;
}) {
  const gt = useGT();
  const { chosen, titleOf } = props;
  const line = (project: EnvironmentProject | undefined) => (
    <span className="flex min-w-0 items-center gap-2">
      {project === undefined ? (
        <FolderIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ProjectFavicon project={project} className="size-4" />
      )}
      <span className="truncate">
        {project === undefined ? gt`All projects` : titleOf(project)}
      </span>
    </span>
  );
  return (
    <Select
      value={chosen?.id ?? ""}
      onValueChange={(project) => props.onChange(project || undefined)}
    >
      <SelectTrigger className="w-52 max-sm:w-full" aria-label={gt`Project`}>
        <SelectValue>{line(chosen)}</SelectValue>
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false}>
        <SelectItem value="">{line(undefined)}</SelectItem>
        {props.projects
          .filter((project) => !project.archivedAt || project === chosen)
          .toSorted((left, right) => titleOf(left).localeCompare(titleOf(right)))
          .map((project) => (
            <SelectItem key={threadKey(project.environmentId, project.id)} value={project.id}>
              {line(project)}
            </SelectItem>
          ))}
      </SelectPopup>
    </Select>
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
  const failed = props.runs.filter((run) => hasRunsStatus(run.thread, "failed")).length;
  const cutOff = props.runs.some(({ thread }) => thread.settledAt === null && wasCutOff(thread));
  const newestFailed = props.runs.find((run) => currentStatus(run.thread) === "failed");
  const toggle = (status: RunsStatus) => () =>
    props.onStatusChange(props.status === status ? null : status);
  return (
    <>
      {newestFailed ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm"
        >
          <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">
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
          label={gt`Failed or cut off`}
          value={failed}
          className={
            counts.failed > 0 ? "text-destructive" : cutOff ? "text-warning-foreground" : undefined
          }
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
  const { thread, at, project, projectTitle, environment } = props.run;
  const m = useMessages();
  const status = runStatusPresentation(gt, thread);
  const took = runDurationMs(thread);
  const by = startedBy(gt, props.run);
  return (
    <TableRow className="relative">
      <TableCell className="@max-md:hidden">
        {status ? (
          <span className={cn("block text-xs font-medium whitespace-normal", status.className)}>
            {status.label}
          </span>
        ) : null}
      </TableCell>
      <TableCell>
        <Link
          to="/$environmentId/$threadId"
          params={{ environmentId: thread.environmentId, threadId: thread.id }}
          // The link covers its row, so the whole row opens the thread.
          className="block truncate text-sm font-medium text-foreground outline-none @max-md:line-clamp-2 @max-md:ps-1 @max-md:whitespace-normal after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          {thread.title}
        </Link>
        {/* Beside the project, a phone would show only the first few letters of how it ended. */}
        <span className="flex min-w-0 items-center gap-x-2 text-muted-foreground @max-md:flex-wrap @max-md:ps-1">
          {status ? (
            <span className={cn("shrink-0 font-medium @md:hidden", status.className)}>
              {status.label}
            </span>
          ) : null}
          {project === null ? null : (
            <span className="flex max-w-1/2 min-w-0 shrink-0 items-center gap-1.5 @max-md:max-w-full">
              <ProjectFavicon project={project} className="size-3.5" />
              <span className="truncate">{projectTitle}</span>
            </span>
          )}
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
  /** The chosen owner, or "status" or "search" when one of them hides the rest. */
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
                  : props.filter === "search"
                    ? gt`Try another word or project.`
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
