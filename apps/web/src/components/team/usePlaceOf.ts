import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useGT } from "gt-react";

import { useProjects } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { threadKey } from "~/state/n5";

/** Where a thread runs: its project, and its box once there is more than one. */
export function usePlaceOf() {
  const gt = useGT();
  const { environments } = useEnvironments();
  const projectTitles = new Map(
    useProjects().map((project) => [
      threadKey(project.environmentId, project.id),
      project.isScratch ? gt`No project` : project.title,
    ]),
  );
  const labelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  return (thread: EnvironmentThreadShell) =>
    [
      projectTitles.get(threadKey(thread.environmentId, thread.projectId)),
      labelById.size > 1 ? labelById.get(thread.environmentId) : undefined,
    ]
      .filter((part) => part)
      .join(" · ");
}
