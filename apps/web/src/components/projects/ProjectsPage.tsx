import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { repositoryGroupingDisplayNameOf } from "@t3tools/contracts/environment";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import {
  FolderPlusIcon,
  HistoryIcon,
  LaptopIcon,
  SettingsIcon,
  SquarePenIcon,
  UsersIcon,
} from "lucide-react";

import { openCommandPalette } from "~/commandPaletteBus";
import { PageEmptyState } from "~/components/PageEmptyState";
import { ProjectPicture } from "~/components/projects/ProjectPicture";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import type { SettingsScopeSearch } from "~/components/settings/settingsScope";
import { useSettingsProjectGroups } from "~/components/settings/useSettingsProjectGroups";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { Faces } from "~/components/team/Faces";
import { ThreadLine } from "~/components/team/ThreadLine";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { PageMark } from "~/components/PageMark";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { type EnvironmentPresentation, useEnvironments } from "~/state/environments";
import {
  currentStatus,
  NEEDS_PERSON,
  threadKey,
  useIsShared,
  useStarterName,
  WORKING,
} from "~/state/n5";

const SHOWN_THREADS = 5;

interface ProjectEntry {
  readonly project: EnvironmentProject;
  /** Newest activity first. */
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly at: number;
  /** Where its name, defaults and actions are, and where it is removed. */
  readonly settings: SettingsScopeSearch | undefined;
}

/** One repository can have several folders. A row stands for one, so its settings do too. */
function settingsOf(
  project: EnvironmentProject,
  groups: ReadonlyArray<SidebarProjectSnapshot>,
): SettingsScopeSearch | undefined {
  if (project.isScratch) return undefined;
  for (const { projectKey, memberProjects } of groups) {
    const own = memberProjects.find(
      (member) => member.environmentId === project.environmentId && member.id === project.id,
    );
    if (own === undefined) continue;
    const checkout = memberProjects.length > 1 ? own.physicalProjectKey : undefined;
    return { project: projectKey, machine: undefined, checkout };
  }
  return undefined;
}

const isOpen = (thread: EnvironmentThreadShell) => {
  const status = currentStatus(thread);
  return WORKING.has(status) || NEEDS_PERSON.has(status);
};

const activityOf = (thread: EnvironmentThreadShell) =>
  Date.parse(resolveThreadActivityTimestamp(thread) ?? "") || 0;

/** Natron: every project by the machine it lives on, who shares it and what is going on there. */
export function ProjectsPage() {
  const gt = useGT();
  const { environments } = useEnvironments();
  const projects = useProjects();
  const threads = useQuietThreadShells();
  const groups = useSettingsProjectGroups();
  const threadsByProject = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const key = threadKey(thread.environmentId, thread.projectId);
    threadsByProject.set(key, [...(threadsByProject.get(key) ?? []), thread]);
  }
  const entries = projects
    .filter((project) => !project.archivedAt)
    .map((project): ProjectEntry => {
      const own = (
        threadsByProject.get(threadKey(project.environmentId, project.id)) ?? []
      ).toSorted((left, right) => activityOf(right) - activityOf(left));
      const newest = own[0];
      return {
        project,
        threads: own,
        at: newest === undefined ? 0 : activityOf(newest),
        settings: settingsOf(project, groups),
      };
    })
    // "No project" is where loose threads go: worth a row only while one of them is open.
    .filter(({ project, threads: own }) => !project.isScratch || own.some(isOpen))
    .toSorted(
      (left, right) =>
        Number(left.project.isScratch ?? false) - Number(right.project.isScratch ?? false) ||
        right.at - left.at ||
        left.project.title.localeCompare(right.project.title),
    );

  return (
    <SidebarInset
      {...workspaceAreaProps("projects", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Projects breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="projects" />
              <h1 className="truncate">
                {gt({ context: "sidebar link: every project on every machine" })`Projects`}
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div
            className="ms-auto flex items-center gap-1 [-webkit-app-region:no-drag]"
            data-workspace-titlebar-controls
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCommandPalette({ open: "add-project" })}
            >
              <FolderPlusIcon />
              <T>Add project</T>
            </Button>
          </div>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-8">
            <p className="px-3 text-sm text-muted-foreground">
              {gt`A project is a folder on one machine. On a box everyone works in the same projects. On your own machine they are only yours.`}
            </p>
            {environments.map((environment) => (
              <MachineProjects
                key={environment.environmentId}
                environment={environment}
                entries={entries.filter(
                  ({ project }) => project.environmentId === environment.environmentId,
                )}
              />
            ))}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function MachineProjects(props: {
  readonly environment: EnvironmentPresentation;
  readonly entries: ReadonlyArray<ProjectEntry>;
}) {
  const gt = useGT();
  const { environment, entries } = props;
  const shared = useIsShared(environment.environmentId);
  const Icon = shared ? UsersIcon : LaptopIcon;
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3">
        <h2 className="text-sm font-medium">{environment.label}</h2>
        {shared === null ? null : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon aria-hidden className="size-3.5 shrink-0" />
            {shared ? gt`Shared with everyone on this box` : gt`Only you`}
          </p>
        )}
      </div>
      {entries.length === 0 ? (
        <PageEmptyState
          className="py-8"
          icon={<FolderPlusIcon />}
          title={gt`No projects yet`}
          description={
            shared
              ? gt`Add a repository once, and everyone on this box can start threads in it.`
              : gt`Add a repository to start threads in it.`
          }
        />
      ) : (
        <SettingsGroup className="@container">
          {entries.map((entry) => (
            <ProjectRow key={entry.project.id} entry={entry} />
          ))}
        </SettingsGroup>
      )}
    </section>
  );
}

/** A project with the threads that work or wait right now. Finished ones are in the history. */
function ProjectRow({ entry }: { readonly entry: ProjectEntry }) {
  const gt = useGT();
  const navigate = useNavigate();
  const startThread = useNewThreadHandler();
  const starterName = useStarterName();
  const { project, threads, settings } = entry;
  const title = project.isScratch ? gt`No project` : project.title;
  const isScheduled = (thread: EnvironmentThreadShell) =>
    scheduledTaskIdOfOrigin(thread.createdByClient) !== null;
  const open = threads.filter(isOpen);
  const people = [...new Set(open.map(starterName))].filter((person) => person !== "");
  const newest = threads[0];
  const repository = project.repositoryIdentity
    ? repositoryGroupingDisplayNameOf(project.repositoryIdentity)
    : undefined;
  const more = open.length - SHOWN_THREADS;
  const showHistory = () => void navigate({ to: "/runs", search: { project: project.id } });
  return (
    <div className="py-1">
      <div className="flex items-center gap-3 px-3 py-1.5">
        {/* The threads below start under the name. */}
        <span className="-me-1 flex shrink-0">
          <ProjectPicture project={project} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-sm font-medium wrap-anywhere">{title}</span>
          <span className="text-xs text-muted-foreground @max-lg:wrap-anywhere @lg:truncate">
            {project.isScratch
              ? gt`Threads without a repository`
              : // Two lines in a narrow list break after a slash, not inside a name.
                (repository ?? project.workspaceRoot).replaceAll("/", "/\u200b")}
          </span>
        </span>
        <Faces names={people} className="@max-lg:hidden" />
        {newest === undefined ? null : (
          <span className="min-w-10 shrink-0 text-end whitespace-nowrap text-xs text-muted-foreground tabular-nums @max-lg:hidden">
            <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(newest)} />
          </span>
        )}
        <span className="flex shrink-0 items-center gap-1">
          <SharedTooltipTrigger
            label={gt`History`}
            render={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`History of ${{ project: title }}`}
                onClick={showHistory}
              />
            }
          >
            <HistoryIcon />
          </SharedTooltipTrigger>
          {settings === undefined ? null : (
            <SharedTooltipTrigger
              label={gt`Project settings`}
              render={
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={gt`Project settings for ${{ project: title }}`}
                  onClick={() => void navigate({ to: "/settings/projects", search: settings })}
                />
              }
            >
              <SettingsIcon />
            </SharedTooltipTrigger>
          )}
          <Button
            size="xs"
            variant="outline"
            aria-label={gt`New thread in ${{ project: title }}`}
            onClick={() =>
              void startThread({ environmentId: project.environmentId, projectId: project.id })
            }
          >
            {/* A narrow list has no room for the words beside a repository's name. */}
            <SquarePenIcon className="@lg:hidden" />
            <span className="@max-lg:hidden">
              <T>New thread</T>
            </span>
          </Button>
        </span>
      </div>
      {open.slice(0, SHOWN_THREADS).map((thread) => (
        <ThreadLine
          key={thread.id}
          thread={thread}
          place={
            isScheduled(thread)
              ? [starterName(thread), gt`Schedule`].filter((part) => part !== "").join(" · ")
              : starterName(thread) || (thread.createdByClient?.label ?? "")
          }
        />
      ))}
      {more > 0 ? (
        <button
          type="button"
          onClick={showHistory}
          className="ms-12 cursor-pointer rounded-sm py-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {gt`${{ count: more }} more open`}
        </button>
      ) : null}
    </div>
  );
}
