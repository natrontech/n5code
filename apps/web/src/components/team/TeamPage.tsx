import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { AuthAccessSnapshot, AuthClientSession } from "@t3tools/contracts";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { CalendarClockIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";

import { pressureCauses, useBoxTrouble } from "~/components/boxes/boxTrouble";
import { resolveThreadStatusPresentation } from "~/components/sidebar/SidebarThreadRow";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { PersonMark } from "~/components/team/PersonMark";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Badge } from "~/components/ui/badge";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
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
  readonly schedule: boolean;
}

interface WeekProject {
  readonly title: string;
  readonly threads: number;
  readonly working: number;
  readonly people: ReadonlySet<string>;
}

/** Who is connected and who works on what, across every environment this client knows. */
export function TeamPage() {
  const gt = useGT();
  const m = useMessages();
  const boxTrouble = useBoxTrouble();
  const { environments } = useEnvironments();
  const access = useAccessSnapshots();
  const labelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const scheduleByThread = useScheduleByThread();
  const active: ActiveThread[] = threads.flatMap((thread) => {
    const status = resolveThreadListStatus(thread);
    if (!WORKING.has(status) && !NEEDS_PERSON.has(status)) return [];
    const schedule = threadSchedule(thread, scheduleByThread);
    return [
      {
        thread,
        status,
        by: schedule ?? thread.createdByClient?.label ?? "",
        schedule: schedule !== null,
      },
    ];
  });
  const needsPerson = active.filter((entry) => NEEDS_PERSON.has(entry.status));
  const working = active.filter((entry) => WORKING.has(entry.status));
  const byStarter = new Map<string, ActiveThread[]>();
  for (const entry of working) {
    const key = `${entry.schedule ? "schedule" : "person"}\n${entry.by}`;
    byStarter.set(key, [...(byStarter.get(key) ?? []), entry]);
  }
  const starters = [...byStarter.values()].flatMap((entries) =>
    entries[0] === undefined ? [] : [{ first: entries[0], entries }],
  );
  const weekProjects = projectsThisWeek(threads, projects, gt`No project`);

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
                      key={`${entry.thread.environmentId}:${entry.thread.id}`}
                      entry={entry}
                      environmentLabel={labelById.get(entry.thread.environmentId) ?? null}
                      showPerson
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

            <TeamSection title={gt`Working now`}>
              {working.length === 0 ? (
                <p className="px-3 text-sm text-muted-foreground">
                  <T>No agent is working right now.</T>
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {starters.map(({ first, entries }) => (
                    <SettingsGroup key={`${first.schedule}:${first.by}`}>
                      <div className="flex items-center gap-2 px-3 py-2.5">
                        {first.schedule ? <ScheduleMark /> : <PersonMark label={first.by} />}
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {first.by === "" ? gt`No person recorded` : first.by}
                        </span>
                        <span className="text-xs text-muted-foreground">{entries.length}</span>
                      </div>
                      {entries.map((entry) => (
                        <ThreadLine
                          key={`${entry.thread.environmentId}:${entry.thread.id}`}
                          entry={entry}
                          environmentLabel={labelById.get(entry.thread.environmentId) ?? null}
                        />
                      ))}
                    </SettingsGroup>
                  ))}
                </div>
              )}
              <p className="px-3 text-xs text-muted-foreground">
                {gt`A thread shows the person or scheduled task that started it. Agents and older threads show neither.`}
              </p>
            </TeamSection>

            <TeamSection title={gt`Connected now`}>
              {access.length === 0 ? (
                <p className="px-3 text-sm text-muted-foreground">
                  <T>No environment is connected.</T>
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {access.map((entry) => (
                    <EnvironmentPeople
                      key={entry.environmentId}
                      label={labelById.get(entry.environmentId) ?? ""}
                      snapshot={entry.snapshot}
                      failed={entry.failed}
                    />
                  ))}
                </div>
              )}
            </TeamSection>

            {weekProjects.length > 0 ? (
              <TeamSection title={gt`Projects this week`}>
                <SettingsGroup>
                  {weekProjects.map((project) => (
                    <div key={project.title} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm">{project.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {gt`${plural(
                            { count: project.threads },
                            {
                              one: part`${{ count: project.threads }} thread`,
                              other: part`${{ count: project.threads }} threads`,
                            },
                          )}`}
                          {project.working > 0
                            ? ` · ${gt`${{ count: project.working }} working`}`
                            : null}
                        </span>
                      </span>
                      <span className="flex shrink-0 -space-x-1.5">
                        {[...project.people].slice(0, 5).map((person) => (
                          <PersonMark key={person} label={person} className="ring-2 ring-card" />
                        ))}
                      </span>
                    </div>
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

function EnvironmentPeople(props: {
  readonly label: string;
  readonly snapshot: AuthAccessSnapshot | null;
  readonly failed: boolean;
}) {
  const gt = useGT();
  const { snapshot } = props;
  const sessions = snapshot?.clientSessions.filter((session) => session.connected) ?? [];
  const offline = (snapshot?.clientSessions.length ?? 0) - sessions.length;
  return (
    <SettingsGroup>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{props.label}</span>
        {snapshot !== null && offline > 0 ? (
          <span className="text-xs text-muted-foreground">
            {gt`${{ count: offline }} paired, offline`}
          </span>
        ) : null}
      </div>
      {props.failed ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">
          <T>This client may not see who else is connected here.</T>
        </p>
      ) : snapshot === null ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">
          <T>Loading</T>
        </p>
      ) : (
        sessions.map((session) => {
          const name = clientName(session);
          return (
            <div key={session.sessionId} className="flex items-center gap-2 px-3 py-2">
              <PersonMark label={name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{name || gt`Unnamed client`}</span>
                {clientMetadata(session).label ? (
                  <span className="truncate text-xs text-muted-foreground">
                    {deviceText(session)}
                  </span>
                ) : null}
              </span>
              {session.current ? (
                <Badge size="sm" variant="secondary">
                  <T>You</T>
                </Badge>
              ) : null}
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />
            </div>
          );
        })
      )}
    </SettingsGroup>
  );
}

function ThreadLine(props: {
  readonly entry: ActiveThread;
  readonly environmentLabel: string | null;
  readonly showPerson?: boolean;
}) {
  const gt = useGT();
  const { thread, status } = props.entry;
  const presentation = resolveThreadStatusPresentation(gt, {
    status,
    goal: thread.goal?.status === "active",
    woke: false,
    unread: false,
  });
  const person = props.entry.by;
  return (
    <Link
      to="/$environmentId/$threadId"
      params={{ environmentId: thread.environmentId, threadId: thread.id }}
      className="flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{thread.title}</span>
        <span className="truncate text-xs text-muted-foreground">
          {props.showPerson && person ? (
            <T>
              <Var>{person}</Var> on <Var>{props.environmentLabel ?? ""}</Var>
            </T>
          ) : (
            props.environmentLabel
          )}
        </span>
      </span>
      {presentation ? (
        <span className={cn("shrink-0 text-xs font-medium", presentation.className)}>
          {presentation.label}
        </span>
      ) : null}
    </Link>
  );
}

/** Projects with threads active in the last seven days, busiest first. */
function projectsThisWeek(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  projects: ReturnType<typeof useProjects>,
  scratchTitle: string,
): WeekProject[] {
  const since = Date.now() - WEEK_MS;
  const titles = new Map(
    projects.map((project) => [
      threadKey(project.environmentId, project.id),
      project.isScratch ? scratchTitle : project.title,
    ]),
  );
  const byTitle = new Map<string, WeekProject>();
  for (const thread of threads) {
    const at = resolveThreadActivityTimestamp(thread);
    if (thread.deletedAt !== null || at === null || Date.parse(at) < since) continue;
    const title = titles.get(threadKey(thread.environmentId, thread.projectId)) ?? scratchTitle;
    const entry = byTitle.get(title) ?? {
      title,
      threads: 0,
      working: 0,
      people: new Set<string>(),
    };
    const person =
      scheduledTaskIdOfOrigin(thread.createdByClient) === null
        ? thread.createdByClient?.label
        : undefined;
    byTitle.set(title, {
      title,
      threads: entry.threads + 1,
      working: entry.working + (WORKING.has(resolveThreadListStatus(thread)) ? 1 : 0),
      people: person ? new Set([...entry.people, person]) : entry.people,
    });
  }
  return [...byTitle.values()].sort((left, right) => right.threads - left.threads);
}
