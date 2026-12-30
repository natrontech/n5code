import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { applyThreadToolOverrides, reaches } from "@t3tools/shared/agentTools";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { PlugIcon, UsersIcon } from "lucide-react";

import { PersonMark } from "~/components/team/PersonMark";
import { useQuietThreadProjection, useQuietThreadShell } from "~/state/entities";
import { useEnvironment } from "~/state/environments";
import { useIsShared, useOtherStarter, useOwnName, useOwnPerson } from "~/state/n5";
import { cn } from "~/lib/utils";
import { useEnvironmentSessionId } from "~/state/session";
import { AskToLook, LookRequestRow } from "./LookRequest";
import { TakeOverThread } from "./TakeOverThread";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { ThreadScheduleRows } from "./ThreadScheduleRows";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
} from "./threadDetailsPanelStyles";

// The transparent border lines these rows up with the ThreadDetailsControl below them.
// Names wrap: a panel this narrow would cut them, and a phone has no tooltip for the rest.
const ROW_CLASS = cn(
  "flex items-center",
  THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
  "h-auto min-h-8 py-1 sm:h-auto",
);

/** Natron: whose thread it is, who else sees it, and which connectors its agent gets. */
export function ThreadDetailsSharing(props: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  /** Null for a draft, which starts as this person's. */
  readonly threadId: ThreadId | null;
}) {
  const gt = useGT();
  const { environmentId, threadId } = props;
  const threadRef = threadId === null ? null : scopeThreadRef(environmentId, threadId);
  const thread = useQuietThreadShell(threadRef);
  const toolOverrides = useQuietThreadProjection(threadRef)?.projection.thread.toolOverrides;
  const environment = useEnvironment(environmentId);
  const sessionId = useEnvironmentSessionId(environmentId);
  const ownName = useOwnName(environmentId);
  const own = useOwnPerson();
  const shared = useIsShared(environmentId);
  const other = useOtherStarter(environmentId, thread?.createdByClient);
  const origin =
    threadId === null && sessionId !== null
      ? { sessionId, label: ownName ?? "" }
      : (thread?.createdByClient ?? undefined);
  const scheduleId = scheduledTaskIdOfOrigin(origin);
  const settings = environment?.serverConfig?.settings;
  const connectors =
    settings === undefined
      ? []
      : Object.entries(
          applyThreadToolOverrides(
            resolveProjectSettings(settings, props.projectId).settings,
            toolOverrides,
          ).mcpServers,
        ).flatMap(([name, server]) => (server.enabled && reaches(server, origin) ? [name] : []));
  const names = connectors.toSorted((left, right) => left.localeCompare(right)).join(", ");
  return (
    <ThreadDetailsSection
      headingId="thread-details-sharing-heading"
      title={gt`Who sees it and connectors`}
      showHeading={false}
    >
      <div>
        {threadId === null || !origin || sessionId === null ? null : scheduleId !== null ? (
          <ThreadScheduleRows
            environmentId={environmentId}
            taskId={scheduleId}
            origin={origin}
            rowClassName={ROW_CLASS}
          />
        ) : (
          <div className={ROW_CLASS}>
            <PersonMark label={other?.label ?? own} small />
            <span className="line-clamp-3 min-w-0 flex-1 wrap-anywhere">
              {other === null ? gt`Your thread` : gt`${{ name: other.label }}'s thread`}
            </span>
            {other === null ? null : (
              <TakeOverThread environmentId={environmentId} threadId={threadId} />
            )}
          </div>
        )}
        {!shared ? null : (
          <div className={ROW_CLASS}>
            <UsersIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            <span className="truncate">{gt`Everyone on this box sees it`}</span>
          </div>
        )}
        {!shared || threadId === null || !thread ? null : !thread.lookRequest ? (
          <AskToLook environmentId={environmentId} threadId={threadId} />
        ) : (
          <LookRequestRow
            className={ROW_CLASS}
            environmentId={environmentId}
            threadId={threadId}
            request={thread.lookRequest}
          />
        )}
        <ThreadDetailsControl
          multiline
          className="py-1"
          render={<Link to="/connectors" search={{ machine: environmentId }} />}
          aria-label={names === "" ? gt`No connectors` : gt`Connectors: ${{ names }}`}
        >
          <PlugIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
          <span className="line-clamp-4 min-w-0 whitespace-normal wrap-anywhere">
            {names === "" ? gt`No connectors` : names}
          </span>
        </ThreadDetailsControl>
      </div>
    </ThreadDetailsSection>
  );
}
