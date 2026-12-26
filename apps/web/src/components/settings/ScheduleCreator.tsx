import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { isPersonName, scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { useGT } from "gt-react";

import { useIsShared, useOtherStarter, useOwnPerson } from "~/state/n5";
import { PersonMark } from "../team/PersonMark";

/** Natron: whom to ask about a schedule on a machine others use too. */
export function ScheduleCreator(props: {
  readonly environmentId: EnvironmentId;
  readonly creator: ScheduledTask["createdByClient"];
}) {
  const gt = useGT();
  const { environmentId, creator } = props;
  const own = useOwnPerson();
  const other = useOtherStarter(environmentId, creator);
  const shared = useIsShared(environmentId);
  if (!shared || creator === undefined || scheduledTaskIdOfOrigin(creator) !== null) return null;
  const name = other === null ? own : other.label;
  if (!isPersonName(name)) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1" data-schedule-creator="">
      <PersonMark label={name} small />
      <span className="truncate">{other === null ? gt`You` : name}</span>
    </span>
  );
}
