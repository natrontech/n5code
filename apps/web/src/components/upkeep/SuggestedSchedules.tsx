import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  findProjectByPath,
  inferProjectTitleFromPath,
} from "@t3tools/client-runtime/state/projects";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { UpkeepSchedule } from "@t3tools/contracts/upkeep";
import { T, useGT, useLocale, useMessages } from "gt-react";
import { CalendarClockIcon } from "lucide-react";
import { useState } from "react";

import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { useSettingsScope } from "~/components/settings/SettingsScopeContext";
import { scheduleLabel } from "~/components/settings/scheduledTasksSettings.logic";
import { Button } from "~/components/ui/button";
import { toastManager } from "~/components/ui/toast";
import { useClientSettings } from "~/hooks/useSettings";
import { newProjectId } from "~/lib/utils";
import { readProjects, waitForProject } from "~/state/entities";
import { useEnvironment } from "~/state/environments";
import { projectEnvironment } from "~/state/projects";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { hasUpkeep } from "~/state/upkeep";
import { useAtomCommand } from "~/state/use-atom-command";
import { missingSchedules, suggestedDraft, type UseTemplate } from "./suggestedSchedules.logic";

/** Natron: the schedules a box should have and nobody created yet, each opening the form filled in. */
export function SuggestedSchedules(props: {
  readonly environmentId: EnvironmentId;
  /** Whether the heading has to say which box it is. */
  readonly named?: boolean;
  readonly onUse: UseTemplate | undefined;
}) {
  const { environmentId, onUse } = props;
  const gt = useGT();
  const messages = useMessages();
  const locale = useLocale();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const { scope } = useSettingsScope();
  const environment = useEnvironment(environmentId);
  const offers = environment !== null && hasUpkeep(environment);
  const upkeep = useEnvironmentQuery(
    offers ? serverEnvironment.liveUpkeep({ environmentId, input: {} }) : null,
  );
  const tasks = useEnvironmentQuery(
    offers ? serverEnvironment.scheduledTasksLive({ environmentId, input: {} }) : null,
  );
  const mayCreate = useAtomValue(
    serverEnvironment.upsertScheduledTask.permissionAtom(environmentId),
  );
  const projectFor = useProjectFor(environmentId);
  const [opening, setOpening] = useState(false);
  // A list narrowed to one project says nothing about the others' schedules.
  const wholeBox = scope.kind === "all" || scope.kind === "environment";
  if (onUse === undefined || !mayCreate || !wholeBox || tasks.data === null) return null;
  const missing = missingSchedules(upkeep.data?.schedules ?? [], tasks.data.tasks);
  if (missing.length === 0) return null;
  const open = async (schedule: UpkeepSchedule) => {
    setOpening(true);
    const projectId = await projectFor(schedule.folder);
    setOpening(false);
    if (projectId !== null) onUse(suggestedDraft(schedule, projectId), environmentId);
  };
  const title =
    props.named && environment !== null
      ? gt`Suggested for ${{ box: environment.label }}`
      : gt`Suggested for this box`;
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="flex min-h-7 items-center text-sm text-muted-foreground">{title}</h3>
      <SettingsGroup className="overflow-hidden">
        {missing.map((schedule) => (
          <div key={schedule.name} className="flex items-center gap-3 px-3 py-2.5">
            <CalendarClockIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm">{schedule.name}</span>
              <span className="text-xs wrap-anywhere text-muted-foreground">
                {scheduleLabel(
                  { type: "interval", everyMs: schedule.everyMinutes * 60_000 },
                  timestampFormat,
                  undefined,
                  null,
                  messages,
                  locale,
                )}{" "}
                · {schedule.detail}
              </span>
            </div>
            <Button
              size="xs"
              variant="outline"
              disabled={opening}
              aria-label={gt`Set up ${{ title: schedule.name }}`}
              onClick={() => void open(schedule)}
            >
              <T>Set up</T>
            </Button>
          </div>
        ))}
      </SettingsGroup>
    </section>
  );
}

/** The project of a folder on a box, added when nobody did yet. Null when that failed. */
function useProjectFor(environmentId: EnvironmentId) {
  const gt = useGT();
  const messages = useMessages();
  const create = useAtomCommand(projectEnvironment.create, { reportFailure: false });
  return async (folder: string): Promise<ProjectId | null> => {
    const known = findProjectByPath(
      readProjects().filter((project) => project.environmentId === environmentId),
      folder,
    );
    if (known !== undefined) return known.id;
    const projectId = newProjectId();
    const result = await create({
      environmentId,
      input: {
        projectId,
        title: inferProjectTitleFromPath(folder),
        workspaceRoot: folder,
        createWorkspaceRootIfMissing: false,
        defaultModelSelection: null,
      },
    });
    if (result._tag === "Success") {
      // Without it the form would open on another project.
      const project = await waitForProject({ environmentId, projectId }).catch(() => null);
      if (project !== null) return projectId;
    } else if (isAtomCommandInterrupted(result)) return null;
    toastManager.add({
      type: "error",
      title: gt`Failed to add project`,
      description:
        (result._tag === "Failure"
          ? thrownErrorMessage(squashAtomCommandFailure(result), messages)
          : null) ?? gt`An error occurred.`,
    });
    return null;
  };
}
