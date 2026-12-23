import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { applyThreadToolOverrides, reaches } from "@t3tools/shared/agentTools";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CalendarClockIcon, PlugIcon, UsersIcon } from "lucide-react";

import { PersonMark } from "~/components/team/PersonMark";
import { useQuietThreadProjection, useQuietThreadShell } from "~/state/entities";
import { useEnvironment } from "~/state/environments";
import {
  useIsShared,
  useOtherScheduleMaker,
  useOtherStarter,
  useOwnName,
  useOwnPerson,
} from "~/state/n5";
import { useEnvironmentSessionId } from "~/state/session";
import { AskToLook, LookRequestRow } from "./LookRequest";
import { TakeOverThread } from "./TakeOverThread";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "./threadDetailsPanelStyles";

// The transparent border lines these rows up with the ThreadDetailsControl below them.
const ROW_CLASS =
  "flex h-8 min-w-0 items-center gap-2.5 border border-transparent px-2.5 text-sm font-medium text-foreground/80";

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
  const scheduleMaker = useOtherScheduleMaker(environmentId, thread?.createdByClient);
  const origin =
    threadId === null && sessionId !== null
      ? { sessionId, label: ownName ?? "" }
      : (thread?.createdByClient ?? undefined);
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
        {threadId === null || !origin || sessionId === null ? null : (
          <div className={ROW_CLASS}>
            {other !== null && scheduledTaskIdOfOrigin(other) !== null ? (
              <CalendarClockIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            ) : (
              <PersonMark label={other?.label ?? own} small />
            )}
            <span className="min-w-0 flex-1 truncate">
              {other === null
                ? gt`Your thread`
                : scheduledTaskIdOfOrigin(other) === null
                  ? gt`${{ name: other.label }}'s thread`
                  : [scheduleMaker, gt`Schedule ${{ name: other.label }}`]
                      .filter((part) => part !== null)
                      .join(" · ")}
            </span>
            {other !== null && scheduledTaskIdOfOrigin(other) === null ? (
              <TakeOverThread environmentId={environmentId} threadId={threadId} />
            ) : null}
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
          render={<Link to="/connectors" search={{ machine: environmentId }} />}
          aria-label={names === "" ? gt`No connectors` : gt`Connectors: ${{ names }}`}
        >
          <PlugIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
          <span className="truncate">{names === "" ? gt`No connectors` : names}</span>
        </ThreadDetailsControl>
      </div>
    </ThreadDetailsSection>
  );
}
