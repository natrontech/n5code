import { useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { ScheduledTasksSettings } from "~/components/settings/ScheduledTasksSettings";
import { SettingsScopeProvider } from "~/components/settings/SettingsScopeContext";
import type { SettingsScopeSearch } from "~/components/settings/settingsScope";
import { SidebarInset } from "~/components/ui/sidebar";
import { workspaceAreaProps } from "~/lib/workspaceFocus";

/** Scheduled tasks as a top-level page: daily work, not a setting. */
export function SchedulesPage() {
  const target = useSearch({ from: "/_chat/schedules" });
  // ponytail: the project/environment filter lives in memory; put it in the URL if people share filtered links.
  const [scope, setScope] = useState<SettingsScopeSearch>({});
  return (
    <SidebarInset
      {...workspaceAreaProps("schedules", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <SettingsScopeProvider search={scope} onChange={setScope}>
          <ScheduledTasksSettings {...target} />
        </SettingsScopeProvider>
      </div>
    </SidebarInset>
  );
}
