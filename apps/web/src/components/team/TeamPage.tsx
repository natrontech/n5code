import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { AuthClientSession } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import * as DateTime from "effect/DateTime";
import { part, plural, T, useGT, useMessages } from "gt-react";
import { CalendarClockIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";

import { pressureCauses, useBoxTrouble } from "~/components/boxes/boxTrouble";
import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { PersonMark } from "~/components/team/PersonMark";
import { ThreadWork } from "~/components/team/ThreadWork";
import { collectPeople, type Person, type PersonThread } from "~/components/team/teamPeople";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import {
  clientName,
  NEEDS_PERSON,
  threadKey,
  threadSchedule,
  useAccessSnapshots,
  useScheduleByThread,
  WORKING,
} from "~/state/n5";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface ActiveThread {
  readonly thread: EnvironmentThreadShell;
  readonly status: ThreadListStatus;
  /** Who started it: a person's label, or a scheduled task's title. */
  readonly by: string;
}

interface WeekProject {
  readonly title: string;
  readonly threads: number;
  readonly working: number;
  readonly people: ReadonlySet<string>;
  readonly latest: EnvironmentThreadShell;
  readonly latestAt: number;
}

/** Who works on what, across every environment this client knows. */
export function TeamPage() {
  const gt = useGT();
  const m = useMessages();
  const boxTrouble = useBoxTrouble();
  const { environments } = useEnvironments();
  const access = useAccessSnapshots();
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const scheduleByThread = useScheduleByThread();
  const since = Date.parse(`${useNowMinute()}:00.000Z`) - WEEK_MS;
  const projectTitles = new Map(
    projects.map((project) => [
      threadKey(project.environmentId, project.id),
      project.isScratch ? gt`No project` : project.title,
    ]),
  );
  const labelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  // Where a thread runs: its project, and its box once there is more than one.
  const placeOf = (thread: EnvironmentThreadShell) =>
    [
      projectTitles.get(threadKey(thread.environmentId, thread.projectId)),
      labelById.size > 1 ? labelById.get(thread.environmentId) : undefined,
    ]
      .filter((part) => part)
      .join(" · ");

  const needsPerson: ActiveThread[] = [];
  const schedules: ActiveThread[] = [];
  const started: PersonThread<EnvironmentThreadShell>[] = [];
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const status = resolveThreadListStatus(thread);
    const schedule = threadSchedule(thread, scheduleByThread);
    const entry = { thread, status, by: schedule ?? thread.createdByClient?.label ?? "" };
    if (NEEDS_PERSON.has(status)) needsPerson.push(entry);
    if (schedule !== null) {
      if (WORKING.has(status)) schedules.push(entry);
      continue;
    }
    const at = resolveThreadActivityTimestamp(thread);
    started.push({
      by: entry.by,
      now: WORKING.has(status) || NEEDS_PERSON.has(status),
      at: at === null ? 0 : Date.parse(at),
      thread,
    });
  }
  const people = collectPeople(
    access.flatMap(({ environmentId, snapshot }) =>
      (snapshot?.clientSessions ?? []).map((session) => ({
        name: clientName(session) || gt`Unnamed client`,
        connected: session.connected,
        current: session.current,
        // A client without a name of its own is called by its device already.
        device: clientMetadata(session).label ? deviceText(session) : clientName(session),
        box: labelById.get(environmentId) ?? "",
        seenAt: session.lastConnectedAt ? DateTime.toEpochMillis(session.lastConnectedAt) : 0,
      })),
    ),
    started,
    since,
  );
  const weekProjects = projectsThisWeek(threads, projectTitles, gt`No project`, since);

  return (
    <SidebarInset
      {...workspaceAreaProps("team", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Team breadcrumb`}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">
                <T context="page title: who is connected and working">Team</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-8">
            {needsPerson.length + boxTrouble.length > 0 ? (
              <TeamSection title={gt`Needs a person`}>
                <SettingsGroup>
                  {needsPerson.map((entry) => (
                    <ThreadLine
                      key={threadKey(entry.thread.environmentId, entry.thread.id)}
                      thread={entry.thread}
                      place={[entry.by, placeOf(entry.thread)].filter((part) => part).join(" · ")}
                      mark={<PersonMark label={entry.by} />}
                    />
                  ))}
                  {boxTrouble.map(({ environment, pressure }) => (
                    <Link
                      key={environment.environmentId}
                      to="/boxes"
                      className="flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <ServerIcon
                        aria-hidden
                        className="size-3.5 shrink-0 text-warning-foreground"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm">{environment.label}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {pressure === undefined
                            ? connectionStatusTitle(environment.connection, m)
                            : gt`Work stalls on this box: ${{ causes: pressureCauses(gt, pressure).join(", ") }}`}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-medium">{gt`See box`}</span>
                    </Link>
                  ))}
                </SettingsGroup>
              </TeamSection>
            ) : null}

            <TeamSection title={gt({ context: "team page section: everyone on the team" })`People`}>
              {people.length > 0 ? (
                <SettingsGroup>
                  {people.map((person) => (
                    <PersonRow
                      key={person.name}
                      person={person}
                      showBoxes={labelById.size > 1}
                      placeOf={placeOf}
                    />
                  ))}
                </SettingsGroup>
              ) : (
                <p className="px-3 text-sm text-muted-foreground">
                  {access.some((entry) => entry.snapshot === null && !entry.failed) ? (
                    <T>Loading</T>
                  ) : (
                    <T>No environment is connected.</T>
                  )}
                </p>
              )}
              {access.map((entry) =>
                entry.failed ? (
                  <p key={entry.environmentId} className="px-3 text-xs text-muted-foreground">
                    {gt`This client may not see who is connected to ${{ box: labelById.get(entry.environmentId) ?? "" }}.`}
                  </p>
                ) : null,
              )}
            </TeamSection>

            {schedules.length > 0 ? (
              <TeamSection title={gt`Schedules running now`}>
                <SettingsGroup>
                  {schedules.map((entry) => (
                    <ThreadLine
                      key={threadKey(entry.thread.environmentId, entry.thread.id)}
                      thread={entry.thread}
                      place={[entry.by, placeOf(entry.thread)].filter((part) => part).join(" · ")}
                      mark={<ScheduleMark />}
                    />
                  ))}
                </SettingsGroup>
              </TeamSection>
            ) : null}

            {weekProjects.length > 0 ? (
              <TeamSection title={gt`Projects this week`}>
                <SettingsGroup>
                  {weekProjects.map((project) => (
                    <Link
                      key={project.title}
                      to="/$environmentId/$threadId"
                      params={{
                        environmentId: project.latest.environmentId,
                        threadId: project.latest.id,
                      }}
                      className={ROW}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{project.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {gt`Latest: ${{ thread: project.latest.title }}`}
                        </span>
                      </span>
                      <span className="flex shrink-0 -space-x-1.5">
                        {[...project.people].slice(0, 5).map((person) => (
                          <PersonMark key={person} label={person} className="ring-2 ring-card" />
                        ))}
                      </span>
                      <span className="w-20 shrink-0 text-end text-xs text-muted-foreground tabular-nums">
                        {project.working > 0
                          ? gt`${{ count: project.working }} working`
                          : gt`${plural(
                              { count: project.threads },
                              {
                                one: part`${{ count: project.threads }} thread`,
                                other: part`${{ count: project.threads }} threads`,
                              },
                            )}`}
                      </span>
                    </Link>
                  ))}
                </SettingsGroup>
              </TeamSection>
            ) : null}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function TeamSection(props: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-3 text-xs font-medium text-muted-foreground">{props.title}</h2>
      {props.children}
    </section>
  );
}

function ScheduleMark() {
  return (
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&>svg]:size-3.5"
    >
      <CalendarClockIcon />
    </span>
  );
}

function clientMetadata(session: AuthClientSession) {
  // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
  return session.client;
}

function deviceText(session: AuthClientSession): string {
  const { browser, os, deviceType } = clientMetadata(session);
  const parts = [browser, os].filter(
    (part): part is string => typeof part === "string" && part.length > 0,
  );
  return parts.length > 0 ? parts.join(" · ") : deviceType;
}

/** One person: whether they are there, on what device, and what they work on or did last. */
function PersonRow(props: {
  readonly person: Person<EnvironmentThreadShell>;
  readonly showBoxes: boolean;
  readonly placeOf: (thread: EnvironmentThreadShell) => string;
}) {
  const gt = useGT();
  const { person } = props;
  const where = [
    ...person.devices.filter((device) => device !== person.name),
    ...(props.showBoxes ? person.boxes : []),
  ];
  const threads = person.now.length > 0 ? person.now : person.latest ? [person.latest] : [];
  return (
    <div className="py-1">
      <div className="flex items-center gap-3 px-3 py-1.5">
        <span className="relative">
          <PersonMark label={person.name} />
          {person.online ? (
            <span
              aria-hidden
              className="absolute -end-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-2 ring-card"
            />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate text-sm font-medium">
            {person.name === "" ? gt`No person recorded` : person.name}
          </span>
          {person.you ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              <T>You</T>
            </span>
          ) : null}
          <span className="truncate text-xs text-muted-foreground">{where.join(" · ")}</span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {person.online ? (
            <T>Online</T>
          ) : person.seenAt > 0 ? (
            <RelativeTimeLabel timestamp={DateTime.formatIso(DateTime.makeUnsafe(person.seenAt))} />
          ) : null}
        </span>
      </div>
      {threads.map((thread) => (
        <ThreadLine
          key={threadKey(thread.environmentId, thread.id)}
          thread={thread}
          place={props.placeOf(thread)}
        />
      ))}
    </div>
  );
}

const ROW =
  "flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** A thread, linked: two lines with a mark, or one line indented under its person. */
function ThreadLine(props: {
  readonly thread: EnvironmentThreadShell;
  readonly place: string;
  readonly mark?: ReactNode;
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
            "truncate text-xs text-muted-foreground",
            mark === undefined && "max-sm:hidden",
          )}
        >
          {props.place}
        </span>
      </span>
      <ThreadWork thread={thread} />
      {status ? (
        <span className={cn("shrink-0 text-xs font-medium", status.className)}>{status.label}</span>
      ) : null}
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
      </span>
    </Link>
  );
}

/** Projects with threads active since then, busiest first. */
function projectsThisWeek(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  titles: ReadonlyMap<string, string>,
  scratchTitle: string,
  since: number,
): WeekProject[] {
  const byTitle = new Map<string, WeekProject>();
  for (const thread of threads) {
    const at = resolveThreadActivityTimestamp(thread);
    if (thread.deletedAt !== null || at === null || Date.parse(at) < since) continue;
    const title = titles.get(threadKey(thread.environmentId, thread.projectId)) ?? scratchTitle;
    const entry = byTitle.get(title);
    const people = new Set(entry?.people);
    if (scheduledTaskIdOfOrigin(thread.createdByClient) === null && thread.createdByClient?.label) {
      people.add(thread.createdByClient.label);
    }
    const newer = entry === undefined || Date.parse(at) > entry.latestAt;
    byTitle.set(title, {
      title,
      threads: (entry?.threads ?? 0) + 1,
      working: (entry?.working ?? 0) + (WORKING.has(resolveThreadListStatus(thread)) ? 1 : 0),
      people,
      latest: newer ? thread : entry.latest,
      latestAt: newer ? Date.parse(at) : entry.latestAt,
    });
  }
  return [...byTitle.values()].sort((left, right) => right.threads - left.threads);
}
