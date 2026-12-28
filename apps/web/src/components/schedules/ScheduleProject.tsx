import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";

import { useProject } from "~/state/entities";

/** Natron: where a schedule works. The page lists every project's schedules. */
export function ScheduleProject(props: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
}) {
  const project = useProject(scopeProjectRef(props.environmentId, props.projectId));
  return project === null ? null : (
    <span className="max-w-full truncate" data-schedule-project="">
      {project.title}
    </span>
  );
}
