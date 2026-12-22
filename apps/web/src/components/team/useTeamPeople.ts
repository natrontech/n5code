import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import type { AuthClientSession } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { useGT } from "gt-react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { useQuietThreadShells } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import {
  clientName,
  NEEDS_PERSON,
  threadSchedule,
  useAccessSnapshots,
  useScheduleByThread,
  WORKING,
} from "~/state/n5";
import { collectPeople, type Person } from "./teamPeople";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function clientMetadata(session: AuthClientSession) {
  // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
  return session.client;
}

function deviceText(session: AuthClientSession): string {
  const { browser, os, deviceType } = clientMetadata(session);
  const parts = [browser, os].filter(
    (part): part is string => typeof part === "string" && part.length > 0,
  );
  return parts.length > 0 ? parts.join(" · ") : deviceType;
}

/** Everyone seen on any box this week, with what they work on. */
export function useTeamPeople(): Person<EnvironmentThreadShell>[] {
  const gt = useGT();
  const { environments } = useEnvironments();
  const access = useAccessSnapshots();
  const threads = useQuietThreadShells();
  const scheduleByThread = useScheduleByThread();
  const since = Date.parse(`${useNowMinute()}:00.000Z`) - WEEK_MS;
  const labelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  return collectPeople(
    access.flatMap(({ environmentId, snapshot }) =>
      (snapshot?.clientSessions ?? []).map((session) => ({
        name: clientName(session) || gt`Unnamed client`,
        connected: session.connected,
        current: session.current,
        // A client without a name of its own is called by its device already.
        device: clientMetadata(session).label ? deviceText(session) : clientName(session),
        box: labelById.get(environmentId) ?? "",
        seenAt: session.lastConnectedAt ? DateTime.toEpochMillis(session.lastConnectedAt) : 0,
      })),
    ),
    threads.flatMap((thread) => {
      if (thread.deletedAt !== null || threadSchedule(thread, scheduleByThread) !== null) return [];
      const status = resolveThreadListStatus(thread);
      const at = resolveThreadActivityTimestamp(thread);
      return [
        {
          by: thread.createdByClient?.label ?? "",
          now: WORKING.has(status) || NEEDS_PERSON.has(status),
          at: at === null ? 0 : Date.parse(at),
          thread,
        },
      ];
    }),
    since,
  );
}
