import { type EnvironmentId, ScheduledTaskId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ClientOrigin } from "@t3tools/contracts/orchestrationV2";
import { isPersonName, personBehind } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarClockIcon, ChevronRightIcon } from "lucide-react";

import { PersonMark } from "~/components/team/PersonMark";
import { useIsShared, useOtherStarter, useOwnPerson } from "~/state/n5";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "./threadDetailsPanelStyles";

/** Natron: the schedule behind a run, with the way there, and who started it or set it up. */
export function ThreadScheduleRows(props: {
  readonly environmentId: EnvironmentId;
  readonly taskId: string;
  readonly origin: OrchestrationV2ClientOrigin;
  readonly rowClassName: string;
}) {
  const gt = useGT();
  const { environmentId, origin } = props;
  const person = personBehind(origin) ?? null;
  const other = useOtherStarter(environmentId, person);
  const own = useOwnPerson();
  const shared = useIsShared(environmentId);
  const name = other === null ? own : other.label;
  const byHand = origin.startedBy !== undefined;
  return (
    <>
      <ThreadDetailsControl
        multiline
        className="py-1"
        render={
          <Link
            to="/schedules"
            search={{ environmentId, taskId: ScheduledTaskId.make(props.taskId) }}
          />
        }
      >
        <CalendarClockIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span className="line-clamp-3 min-w-0 flex-1 whitespace-normal wrap-anywhere">{gt`Schedule ${{ name: origin.label }}`}</span>
        <ChevronRightIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      </ThreadDetailsControl>
      {!shared || person === null || !isPersonName(name) ? null : (
        <div className={props.rowClassName}>
          <PersonMark label={name} small />
          <span className="line-clamp-3 min-w-0 flex-1 wrap-anywhere">
            {other === null
              ? byHand
                ? gt`Started by you`
                : gt`Set up by you`
              : byHand
                ? gt`Started by ${{ name }}`
                : gt`Set up by ${{ name }}`}
          </span>
        </div>
      )}
    </>
  );
}
