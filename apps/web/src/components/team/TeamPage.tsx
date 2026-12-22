import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { Link } from "@tanstack/react-router";
import * as DateTime from "effect/DateTime";
import { T, useGT, useMessages } from "gt-react";
import { CalendarClockIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";

import { pressureCauses, useBoxTrouble } from "~/components/boxes/boxTrouble";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { OwnPicture } from "~/components/team/OwnPicture";
import { PersonMark } from "~/components/team/PersonMark";
import { ThreadLine } from "~/components/team/ThreadLine";
import type { Person } from "~/components/team/teamPeople";
import { useTeamPeople } from "~/components/team/useTeamPeople";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { PageMark } from "~/components/PageMark";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import {
  NEEDS_PERSON,
  threadKey,
  threadSchedule,
  useAccessSnapshots,
  useOwnPerson,
  useScheduleByThread,
  useStarterName,
  WORKING,
} from "~/state/n5";

interface ActiveThread {
  readonly thread: EnvironmentThreadShell;
  readonly status: ThreadListStatus;
  /** Who started it: a person's label, or a scheduled task's title. */
  readonly by: string;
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
  const starterName = useStarterName();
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
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const status = resolveThreadListStatus(thread);
    const schedule = threadSchedule(thread, scheduleByThread);
    const entry = { thread, status, by: schedule ?? starterName(thread) };
    if (NEEDS_PERSON.has(status)) needsPerson.push(entry);
    if (schedule !== null && WORKING.has(status)) schedules.push(entry);
  }
  const people = useTeamPeople();

  return (
    <SidebarInset
      {...workspaceAreaProps("team", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Team breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="team" />
              <h1 className="truncate">
                <T context="page title: who is connected and working">Team</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-8">
            <p className="px-3 text-sm text-muted-foreground">
              {gt`Who is connected, and what their agents are working on.`}
            </p>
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

/** One person: whether they are there, on what device, and what they work on or did last. */
function PersonRow(props: {
  readonly person: Person<EnvironmentThreadShell>;
  readonly showBoxes: boolean;
  readonly placeOf: (thread: EnvironmentThreadShell) => string;
}) {
  const gt = useGT();
  const own = useOwnPerson();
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
            {person.name !== ""
              ? person.name
              : person.online
                ? gt`Devices without a name`
                : gt`No person recorded`}
          </span>
          {person.you && own !== gt`You` ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              <T>You</T>
            </span>
          ) : null}
          <span className="truncate text-xs text-muted-foreground">{where.join(" · ")}</span>
        </span>
        {person.you ? <OwnPicture name={person.name} /> : null}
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
