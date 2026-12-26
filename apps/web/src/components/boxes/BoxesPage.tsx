import { useAtomValue } from "@effect/atom-react";
import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { HostResourcesSnapshot } from "@t3tools/contracts/resourceTelemetry";
import { Link } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { useGT, useMessages } from "gt-react";
import { CalendarClockIcon, ServerIcon } from "lucide-react";
import { useState } from "react";

import { APP_VERSION } from "~/branding";
import { openCommandPalette } from "~/commandPaletteBus";
import { pressureCauses } from "~/components/boxes/boxTrouble";
import { usageThisWeek } from "~/components/boxes/boxUse";
import { PageEmptyState } from "~/components/PageEmptyState";
import { AddEnvironmentDialog } from "~/components/settings/AddEnvironmentDialog";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { Faces } from "~/components/team/Faces";
import { PersonMark } from "~/components/team/PersonMark";
import { BoxUpkeep } from "~/components/upkeep/BoxUpkeep";
import { useTeamPeople } from "~/components/team/useTeamPeople";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { PageMark } from "~/components/PageMark";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Button } from "~/components/ui/button";
import { SidebarInset, useSidebarMobile } from "~/components/ui/sidebar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { isElectron } from "~/env";
import {
  readLastUsedProjectKey,
  resolveDefaultProjectRef,
  useNewThreadHandler,
} from "~/hooks/useHandleNewThread";
import { formatBytes } from "~/lib/formatBytes";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { readProjects, useQuietThreadShells } from "~/state/entities";
import {
  type EnvironmentPresentation,
  useEnvironments,
  usePrimaryEnvironmentId,
} from "~/state/environments";
import { countThreads, useSidebarThreadOwner, useStarterName } from "~/state/n5";
import { environmentHostPressureAtom } from "~/state/presentation";
import { serverEnvironment } from "~/state/server";
import { hasUpkeep } from "~/state/upkeep";
import { useUiStateStore } from "~/uiStateStore";

const IDLE_RESOURCES = Atom.make(AsyncResult.initial<HostResourcesSnapshot, never>()).pipe(
  Atom.withLabel("web-boxes:idle-resources"),
);

const PHASE_DOT: Record<EnvironmentPresentation["connection"]["phase"], string> = {
  connected: "bg-success",
  connecting: "bg-muted-foreground",
  reconnecting: "bg-warning",
  available: "bg-muted-foreground",
  offline: "bg-muted-foreground",
  error: "bg-destructive",
  unsupported: "bg-destructive",
};

/** Natron: every machine this client reaches, its health, who is on it and what runs there. */
export function BoxesPage() {
  const gt = useGT();
  const { environments } = useEnvironments();
  const threads = useQuietThreadShells();
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const savedEnvironments = environments.filter(
    (environment) => environment.entry.target._tag !== "PrimaryConnectionTarget",
  );
  const threadsById = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    threadsById.set(thread.environmentId, [
      ...(threadsById.get(thread.environmentId) ?? []),
      thread,
    ]);
  }

  return (
    <SidebarInset
      {...workspaceAreaProps("boxes", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Boxes breadcrumb`}>
            <WorkspaceBreadcrumbItem current className="gap-2">
              <PageMark page="boxes" />
              <h1 className="truncate">
                {gt({ context: "sidebar link: the machines that run agents" })`Boxes`}
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div
            className="ms-auto flex items-center gap-1 [-webkit-app-region:no-drag]"
            data-workspace-titlebar-controls
          >
            <AddEnvironmentDialog
              open={addOpen}
              routeTarget={null}
              error={addError}
              savedEnvironments={savedEnvironments}
              box
              onOpenChange={(open) => {
                setAddOpen(open);
                if (!open) setAddError(null);
              }}
              onErrorChange={setAddError}
            />
          </div>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-4">
            <p className="px-3 text-sm text-muted-foreground">
              {gt`Every machine this app reaches: its health, who is on it and what runs there.`}
            </p>
            {environments.length === 0 ? (
              <PageEmptyState
                className="py-12"
                icon={<ServerIcon />}
                title={gt`No box yet`}
                description={gt`Add a box over SSH. Agents run there; this app is your window to it.`}
              />
            ) : (
              // The page's own width counts, not the window's: rail and threads take their share.
              <div className="@container">
                <div
                  className={cn(
                    "grid grid-cols-1 gap-3",
                    environments.length > 1 && "@2xl:grid-cols-2",
                  )}
                >
                  {environments.map((environment) => (
                    <BoxCard
                      key={environment.environmentId}
                      environment={environment}
                      threads={threadsById.get(environment.environmentId) ?? []}
                    />
                  ))}
                </div>
              </div>
            )}
            {environments.filter(hasUpkeep).map((environment) => (
              <BoxUpkeep
                key={environment.environmentId}
                environment={environment}
                named={environments.length > 1}
              />
            ))}
            <UseByPerson threads={threads} environments={environments} />
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function BoxCard(props: {
  readonly environment: EnvironmentPresentation;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const gt = useGT();
  const m = useMessages();
  const { environment } = props;
  const environmentId = environment.environmentId;
  const connected = environment.connection.phase === "connected";
  const result = useAtomValue(
    connected ? serverEnvironment.liveHostResources({ environmentId, input: {} }) : IDLE_RESOURCES,
  );
  const sample = connected && result._tag === "Success" ? result.value : null;
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    pressures.get(environmentId),
  );
  const causes = pressureCauses(gt, pressure);
  const people = useTeamPeople().filter((person) => person.boxes.includes(environment.label));
  const counts = countThreads(props.threads);
  const version = environment.serverConfig?.environment.serverVersion ?? null;
  const isPrimary = usePrimaryEnvironmentId() === environmentId;

  return (
    <SettingsGroup className="@container">
      {/* The buttons go below a name that has no room beside them. */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        <span className="flex min-w-0 flex-auto items-center gap-2">
          <span
            aria-hidden
            className={cn("size-2 shrink-0 rounded-full", PHASE_DOT[environment.connection.phase])}
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span className="truncate text-sm font-medium">{environment.label}</span>
            {/* The green dot says it already, and the name needs the room. */}
            <span className={cn("truncate text-xs text-muted-foreground", connected && "sr-only")}>
              {connectionStatusTitle(environment.connection, m)}
            </span>
          </span>
        </span>
        {connected ? <BoxActions environmentId={environmentId} /> : null}
      </div>
      {sample ? (
        <div className="grid gap-x-4 gap-y-2.5 px-3 py-3 text-xs @md:grid-cols-3">
          <Gauge
            label={gt`CPU`}
            value={
              sample.cpuUtilization === null ? "" : `${Math.round(sample.cpuUtilization * 100)}%`
            }
            share={sample.cpuUtilization}
            warn={pressure?.cpu !== undefined && pressure.cpu !== "none"}
          />
          <Gauge
            label={gt`Memory`}
            value={gt`${{ free: formatBytes(sample.availableMemoryBytes) }} free`}
            share={1 - sample.availableMemoryBytes / sample.totalMemoryBytes}
            warn={pressure?.memory !== undefined && pressure.memory !== "none"}
          />
          <Gauge
            label={gt`Disk`}
            value={
              typeof sample.diskFreeBytes === "number"
                ? gt`${{ free: formatBytes(sample.diskFreeBytes) }} free`
                : ""
            }
            share={
              typeof sample.diskFreeBytes === "number" && sample.diskTotalBytes
                ? 1 - sample.diskFreeBytes / sample.diskTotalBytes
                : null
            }
            warn={pressure?.disk !== undefined && pressure.disk !== "none"}
          />
        </div>
      ) : null}
      {causes.length > 0 ? (
        <p className="px-3 py-2 text-xs text-warning-foreground">
          {gt`Work stalls on this box: ${{ causes: causes.join(", ") }}`}
        </p>
      ) : null}
      {connected ? (
        <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
          <Faces names={people.map((person) => person.name)} />
          <span className="min-w-0 flex-1 truncate">
            {counts.working + counts.needsPerson === 0
              ? gt`No agent is working`
              : gt`${{ working: counts.working }} working, ${{ waiting: counts.needsPerson }} waiting for a person`}
          </span>
        </div>
      ) : null}
      <div className="flex items-center gap-3 px-3 py-2 text-xs">
        {version ? (
          <span className="me-auto truncate text-muted-foreground">
            {gt`Version`} {version}
            {version === APP_VERSION ? (
              <span className="@max-md:hidden">, {gt`same as your app`}</span>
            ) : null}
          </span>
        ) : (
          <span className="me-auto" />
        )}
        {connected ? (
          <Link
            to="/connectors"
            search={{ machine: environmentId }}
            className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {gt({ context: "sidebar link: MCP servers and tools agents can use" })`Connectors`}
          </Link>
        ) : null}
        <Link
          // The box this page comes from has its own settings; the others are saved connections.
          to={isPrimary ? "/settings/access" : "/settings/connections"}
          className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {gt`Settings`}
        </Link>
      </div>
    </SettingsGroup>
  );
}

function BoxActions({ environmentId }: Pick<EnvironmentPresentation, "environmentId">) {
  const gt = useGT();
  const { environments } = useEnvironments();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const handleNewThread = useNewThreadHandler();
  const projectOrder = useUiStateStore((store) => store.projectOrder);
  const excluded = useUiStateStore((store) => store.sidebarExcludedEnvironmentIds);
  const [, setThreadOwner] = useSidebarThreadOwner();
  const others = environments
    .map((environment) => environment.environmentId)
    .filter((id) => id !== environmentId);
  const showsOnlyThis = others.length > 0 && others.every((id) => excluded.includes(id));

  const startThread = () => {
    const project = resolveDefaultProjectRef(
      readProjects().filter((candidate) => candidate.environmentId === environmentId),
      projectOrder,
      readLastUsedProjectKey(),
    );
    if (project === null) openCommandPalette({ open: "add-project" });
    else void handleNewThread(project);
  };
  const showThreads = () => {
    useUiStateStore.setState({
      sidebarExcludedEnvironmentIds: showsOnlyThis ? [] : others,
      sidebarProjectScopeKeys: [],
    });
    setThreadOwner("everyone");
    if (isMobile) setOpenMobile(true);
  };

  return (
    <span className="ms-auto flex flex-wrap items-center justify-end gap-1">
      {others.length > 0 ? (
        <Button size="xs" variant="ghost" onClick={showThreads}>
          {showsOnlyThis ? gt`Show threads of all boxes` : gt`Show its threads`}
        </Button>
      ) : null}
      <Button size="xs" variant="outline" onClick={startThread}>
        {gt`New thread here`}
      </Button>
    </span>
  );
}

function UseByPerson(props: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
}) {
  const gt = useGT();
  const people = usageThisWeek(props.threads, useStarterName());
  if (people.length === 0) return null;
  const labels = new Map<string, string>(
    props.environments.map((environment) => [environment.environmentId, environment.label]),
  );
  return (
    <section className="mt-4 flex flex-col gap-2.5">
      <h2 className="px-3 text-xs font-medium text-muted-foreground">
        {gt`Use by person, last 7 days`}
      </h2>
      <SettingsGroup className="@container overflow-hidden">
        <Table className="table-fixed" aria-label={gt`Use by person, last 7 days`}>
          <TableHeader>
            <TableRow>
              <TableHead>{gt`Who`}</TableHead>
              <TableHead className="w-24">
                <span className={cn("block text-end", labels.size > 1 && "@max-lg:pe-1")}>
                  {gt`Threads`}
                </span>
              </TableHead>
              {labels.size > 1 ? (
                <TableHead className="@max-lg:hidden">{gt`Mostly on`}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {people.map((person) => (
              <TableRow key={`${person.schedules}:${person.name}`}>
                <TableCell>
                  <span className="flex min-w-0 items-center gap-2">
                    {person.schedules ? (
                      <CalendarClockIcon
                        aria-hidden
                        className="mx-1 size-4 shrink-0 text-muted-foreground"
                      />
                    ) : (
                      <PersonMark label={person.name} />
                    )}
                    {/* Beside the notes, a narrow list would cut the name away. */}
                    <span className="flex min-w-0 flex-col @lg:flex-row @lg:items-baseline @lg:gap-2">
                      <span className="truncate">
                        {person.schedules
                          ? gt({
                              context: "sidebar link: prompts that run on a schedule",
                            })`Schedules`
                          : person.name || gt`Devices without a name`}
                      </span>
                      {person.schedules || person.scheduled === 0 ? null : (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {gt`${{ count: person.scheduled }} from schedules`}
                        </span>
                      )}
                      {labels.size > 1 ? (
                        <span className="truncate text-xs text-muted-foreground @lg:hidden">
                          {gt`Mostly on`} {labels.get(busiestBox(person.byBox))}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  <span
                    className={cn("block text-end tabular-nums", labels.size > 1 && "@max-lg:pe-1")}
                  >
                    {person.total}
                  </span>
                </TableCell>
                {labels.size > 1 ? (
                  <TableCell className="@max-lg:hidden">
                    <span className="block truncate text-muted-foreground">
                      {labels.get(busiestBox(person.byBox))}
                    </span>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SettingsGroup>
      <p className="px-3 text-xs text-muted-foreground">
        {gt`Older settled threads are not counted.`}
      </p>
    </section>
  );
}

const busiestBox = (byBox: ReadonlyMap<string, number>) =>
  [...byBox].reduce((best, entry) => (entry[1] > best[1] ? entry : best), ["", 0] as const)[0];

function Gauge(props: {
  readonly label: string;
  readonly value: string;
  /** How full it is, 0 to 1; null when the box does not say. */
  readonly share: number | null;
  readonly warn: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="text-muted-foreground">{props.label}</span>
        <span
          className={cn(
            "truncate font-medium tabular-nums",
            props.warn && "text-warning-foreground",
          )}
        >
          {props.value}
        </span>
      </span>
      {props.share === null ? null : (
        <span aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
          <span
            className={cn(
              "block h-full rounded-full",
              props.warn ? "bg-warning" : "bg-foreground/30",
            )}
            style={{ width: `${Math.round(props.share * 100)}%` }}
          />
        </span>
      )}
    </span>
  );
}
