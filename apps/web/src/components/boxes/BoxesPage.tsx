import { useAtomValue } from "@effect/atom-react";
import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { AuthAccessSnapshot, HostPressure, HostResourcesSnapshot } from "@t3tools/contracts";
import { Link } from "@tanstack/react-router";
import { AsyncResult, Atom } from "effect/reactivity";
import { T, useGT, useMessages } from "gt-react";
import { ServerIcon } from "lucide-react";
import { useState } from "react";

import { PageEmptyState } from "~/components/PageEmptyState";
import { AddEnvironmentDialog } from "~/components/settings/AddEnvironmentDialog";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { PersonMark } from "~/components/team/PersonMark";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { formatBytes } from "~/lib/formatBytes";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useQuietThreadShells } from "~/state/entities";
import { type EnvironmentPresentation, useEnvironments } from "~/state/environments";
import { countThreads, useAccessSnapshots } from "~/state/n5";
import { environmentHostPressureAtom } from "~/state/presentation";
import { serverEnvironment } from "~/state/server";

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
  const access = useAccessSnapshots();
  const threads = useQuietThreadShells();
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const savedEnvironments = environments.filter(
    (environment) => environment.entry.target._tag !== "PrimaryConnectionTarget",
  );
  const snapshotById = new Map(access.map((entry) => [entry.environmentId, entry.snapshot]));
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
            <WorkspaceBreadcrumbItem current>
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
              <div className="grid gap-3 sm:grid-cols-2">
                {environments.map((environment) => (
                  <BoxCard
                    key={environment.environmentId}
                    environment={environment}
                    snapshot={snapshotById.get(environment.environmentId) ?? null}
                    threads={threadsById.get(environment.environmentId) ?? []}
                  />
                ))}
              </div>
            )}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function BoxCard(props: {
  readonly environment: EnvironmentPresentation;
  readonly snapshot: AuthAccessSnapshot | null;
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
  const people = (props.snapshot?.clientSessions ?? []).filter((session) => session.connected);
  const counts = countThreads(props.threads);
  const version = environment.serverConfig?.environment.serverVersion ?? null;

  return (
    <SettingsGroup>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span
          aria-hidden
          className={cn("size-2 shrink-0 rounded-full", PHASE_DOT[environment.connection.phase])}
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{environment.label}</span>
        <span className="truncate text-xs text-muted-foreground">
          {connectionStatusTitle(environment.connection, m)}
        </span>
      </div>
      {sample ? (
        <div className="grid grid-cols-3 gap-2 px-3 py-2.5 text-xs">
          <Gauge
            label={gt`CPU`}
            value={
              sample.cpuUtilization === null ? "" : `${Math.round(sample.cpuUtilization * 100)}%`
            }
            warn={pressure?.cpu !== undefined && pressure.cpu !== "none"}
          />
          <Gauge
            label={gt`Memory`}
            value={`${formatBytes(sample.totalMemoryBytes - sample.availableMemoryBytes)} / ${formatBytes(sample.totalMemoryBytes)}`}
            warn={pressure?.memory !== undefined && pressure.memory !== "none"}
          />
          <Gauge
            label={gt`Disk`}
            value={
              typeof sample.diskFreeBytes === "number"
                ? gt`${{ free: formatBytes(sample.diskFreeBytes) }} free`
                : ""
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
          <span className="flex shrink-0 -space-x-1.5">
            {people.slice(0, 6).map((session) => (
              <PersonMark
                key={session.sessionId}
                // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
                label={session.client.label ?? ""}
                className="ring-2 ring-card"
              />
            ))}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {gt`${{ working: counts.working }} working, ${{ waiting: counts.needsPerson }} waiting for a person`}
          </span>
        </div>
      ) : null}
      <div className="flex items-center gap-3 px-3 py-2 text-xs">
        {version ? (
          <span className="me-auto truncate text-muted-foreground">
            {gt`Version`} {version}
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
          to="/settings/connections"
          className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {gt`Settings`}
        </Link>
      </div>
    </SettingsGroup>
  );
}

function Gauge(props: { readonly label: string; readonly value: string; readonly warn: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-muted-foreground">{props.label}</span>
      <span
        className={cn("truncate font-medium tabular-nums", props.warn && "text-warning-foreground")}
      >
        {props.value}
      </span>
    </span>
  );
}

function pressureCauses(gt: ReturnType<typeof useGT>, pressure: HostPressure | undefined) {
  if (pressure === undefined) return [];
  return [
    pressure.memory !== "none" ? gt`Memory` : null,
    pressure.cpu !== "none" ? gt`CPU` : null,
    pressure.io !== "none" || pressure.disk !== "none" ? gt`Disk` : null,
  ].filter((cause): cause is string => cause !== null);
}
