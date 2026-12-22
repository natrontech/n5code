import { useNavigate, useSearch } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { ToolsSettingsPanel } from "~/components/settings/ToolsSettingsPanel";
import {
  SettingsScopeProvider,
  useSettingsScope,
} from "~/components/settings/SettingsScopeContext";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { PageMark } from "~/components/PageMark";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { SidebarInset } from "~/components/ui/sidebar";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useEnvironments } from "~/state/environments";

/** Natron: the MCP servers and tools agents use, per box, as a page of its own. */
export function ConnectorsPage() {
  const search = useSearch({ from: "/_chat/connectors" });
  const navigate = useNavigate();
  return (
    <SidebarInset
      {...workspaceAreaProps("connectors", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <SettingsScopeProvider
          search={search}
          singleEnvironment
          onChange={(next) => void navigate({ to: "/connectors", search: next, replace: true })}
        >
          <ConnectorsHeader />
          <ToolsSettingsPanel />
        </SettingsScopeProvider>
      </div>
    </SidebarInset>
  );
}

function ConnectorsHeader() {
  const gt = useGT();
  const { environment, selectScope } = useSettingsScope();
  const { environments } = useEnvironments();
  const connected = environments.filter((candidate) => candidate.connection.phase === "connected");
  return (
    <WorkspacePageHeader electron={isElectron} className="relative bg-background">
      <WorkspaceBreadcrumb ariaLabel={gt`Connectors breadcrumb`}>
        <WorkspaceBreadcrumbItem current className="gap-2">
          <PageMark page="connectors" />
          <h1 className="truncate">
            {gt({ context: "sidebar link: MCP servers and tools agents can use" })`Connectors`}
          </h1>
        </WorkspaceBreadcrumbItem>
      </WorkspaceBreadcrumb>
      {connected.length > 1 ? (
        <div
          className="ms-auto flex items-center gap-1 [-webkit-app-region:no-drag]"
          data-workspace-titlebar-controls
        >
          <ToggleGroup
            aria-label={gt`Box`}
            variant="segmented"
            value={environment ? [environment.environmentId] : []}
            onValueChange={(next) => {
              const machine = next[0];
              if (typeof machine === "string") selectScope({ machine });
            }}
          >
            {connected.map((candidate) => (
              <Toggle key={candidate.environmentId} value={candidate.environmentId}>
                {candidate.label}
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
    </WorkspacePageHeader>
  );
}
