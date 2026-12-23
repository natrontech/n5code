import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import {
  type AuthAccessSnapshot,
  type AuthClientSession,
  EnvironmentAuthorizationError,
  type EnvironmentId,
  type ScheduledTask,
  type ThreadId,
} from "@t3tools/contracts";
import {
  concernsPerson,
  isOwnOrigin,
  isPersonName,
  scheduledTaskIdOfOrigin,
} from "@t3tools/shared/scheduleOrigin";
import * as Cause from "effect/Cause";
import * as Schema from "effect/Schema";
import { AsyncResult, Atom, type AtomRegistry } from "effect/reactivity";
import { useGT } from "gt-react";
import { useEffect } from "react";

import { collectWorkOwners, type WorkOwners } from "../components/team/workOwners";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { authEnvironment } from "./auth";
import { useQuietThreadShells } from "./entities";
import { environmentAtomList, environmentIdsKey } from "./environmentAtomList";
import { useEnvironments } from "./environments";
import { environmentServerConfigsAtom, serverEnvironment } from "./server";
import { environmentSession, useEnvironmentSessionId, useOwnSessionIds } from "./session";

// Natron: what the team pages and the sidebar counts read, shared so each stream opens once.

const scheduledTasksAtom = environmentAtomList("web-n5-scheduled-tasks", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

/** The client that made each schedule on a machine, by task id. Alerts live outside React. */
export const scheduleMakersAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const live = get(serverEnvironment.scheduledTasksLive({ environmentId, input: {} }));
    const tasks = AsyncResult.getOrElse(live, () => null)?.tasks ?? [];
    return new Map(tasks.map((task) => [String(task.id), task.createdByClient]));
  }).pipe(Atom.withLabel(`web-n5-schedule-makers:${environmentId}`)),
);

const accessAtom = environmentAtomList("web-n5-access", (environmentId) =>
  authEnvironment.accessChanges({ environmentId, input: null }),
);

export const WORKING: ReadonlySet<ThreadListStatus> = new Set(["preparing", "working"]);
export const NEEDS_PERSON: ReadonlySet<ThreadListStatus> = new Set([
  "approval",
  "input",
  "action",
  "request",
  "failed",
  "limited",
]);

export const threadKey = (environmentId: string, id: string) => `${environmentId}\n${id}`;

function useConnectedEnvironmentIds(): EnvironmentId[] {
  const { environments } = useEnvironments();
  return environments.flatMap((environment) =>
    environment.connection.phase === "connected" && environment.serverConfig !== null
      ? [environment.environmentId]
      : [],
  );
}

interface EnvironmentTasks {
  readonly environmentId: EnvironmentId;
  /** Null while loading or when this client may not read them. */
  readonly tasks: ReadonlyArray<ScheduledTask> | null;
}

/** Scheduled tasks of every connected environment. */
export function useScheduledTaskLists(): EnvironmentTasks[] {
  const ids = useConnectedEnvironmentIds();
  const results = useAtomValue(scheduledTasksAtom(environmentIdsKey(ids)));
  return ids.map((environmentId, index) => {
    const result = results[index];
    return {
      environmentId,
      tasks:
        result === undefined ? null : (AsyncResult.getOrElse(result, () => null)?.tasks ?? null),
    };
  });
}

interface EnvironmentAccess {
  readonly environmentId: EnvironmentId;
  readonly snapshot: AuthAccessSnapshot | null;
  readonly failed: boolean;
}

/** Who is paired with each connected environment. */
export function useAccessSnapshots(): EnvironmentAccess[] {
  const ids = useConnectedEnvironmentIds();
  const results = useAtomValue(accessAtom(environmentIdsKey(ids)));
  return ids.map((environmentId, index) => {
    const result = results[index];
    // The subscription yields stream events; its projection makes each one a full snapshot.
    const event = result === undefined ? null : AsyncResult.getOrElse(result, () => null);
    return {
      environmentId,
      snapshot: event?.type === "snapshot" ? event.payload : null,
      failed: result?._tag === "Failure",
    };
  });
}

/** A client's name as boxes write it on threads: its label, or its browser and system. */
export function clientName(session: AuthClientSession): string {
  // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
  const { label, browser, os } = session.client;
  return label || [browser, os].filter((part) => part).join(" on ");
}

/** This client's own name, as the first environment that paired it shows it to others. */
export function useOwnLabel(): string | null {
  const access = useAccessSnapshots();
  for (const { snapshot } of access) {
    const own = snapshot?.clientSessions.find((session) => session.current);
    // On a laptop the app's own machine comes first; the name is on the box.
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
    if (own && (!own.client.label || isPersonName(own.client.label)))
      return clientName(own) || null;
  }
  return null;
}

/** What this person is called wherever people are listed, on every machine alike. */
export function useOwnPerson(): string {
  const gt = useGT();
  return useOwnLabel() ?? gt`You`;
}

/** The name this client paired with. A browser without one is null: its fallback name is shared. */
const ownNameAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get): string | null => {
    const event = AsyncResult.getOrElse(
      get(authEnvironment.accessChanges({ environmentId, input: null })),
      () => null,
    );
    if (event?.type !== "snapshot") return null;
    const own = event.payload.clientSessions.find((session) => session.current);
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
    const label = own?.client.label;
    return isPersonName(label) ? label : null;
  }).pipe(Atom.withLabel(`web-n5-own-name:${environmentId}`)),
);

const ownNamesAtom = environmentAtomList("web-n5-own-names", ownNameAtom);

const isRefusal = Schema.is(EnvironmentAuthorizationError);

export const sharedAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get): boolean | null => {
    const result = get(authEnvironment.accessChanges({ environmentId, input: null }));
    // A machine that refuses to say who is on it is someone else's, so others work there too.
    if (AsyncResult.isFailure(result) && isRefusal(Cause.squash(result.cause))) return true;
    const event = AsyncResult.getOrElse(result, () => null);
    if (event?.type !== "snapshot") return null;
    // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
    return event.payload.clientSessions.some((session) => isPersonName(session.client.label));
  }).pipe(Atom.withLabel(`web-n5-shared:${environmentId}`)),
);

const sharedListAtom = environmentAtomList("web-n5-shared-list", sharedAtom);

/** Whether others work on an environment: someone paired with it by name. Null while unknown. */
export const useIsShared = (environmentId: EnvironmentId) =>
  useAtomValue(sharedAtom(environmentId));

/** Those of these environments that others work on too. */
export function useSharedEnvironments<A extends { readonly environmentId: EnvironmentId }>(
  environments: readonly A[],
): readonly A[] {
  const shared = useAtomValue(
    sharedListAtom(environmentIdsKey(environments.map((it) => it.environmentId))),
  );
  return environments.filter((_, index) => shared[index] === true);
}

/** The name this person paired with on an environment, or null for a browser without one. */
export const useOwnName = (environmentId: EnvironmentId) =>
  useAtomValue(ownNameAtom(environmentId));

const picturesAtom = Atom.make(
  (get) =>
    new Map(
      [...get(environmentServerConfigsAtom).values()].flatMap(({ settings }) =>
        Object.entries(settings.peoplePictures),
      ),
    ),
).pipe(Atom.withLabel("web-n5-people-pictures"));

/** The picture a person chose on any connected box. */
export const usePersonPicture = (name: string) =>
  useAtomValue(picturesAtom, (pictures) => pictures.get(name));

/** Where this person has a name, with it: every place that shows them to others. */
export function useOwnNames(): { environmentId: EnvironmentId; name: string }[] {
  const ids = useConnectedEnvironmentIds();
  const names = useAtomValue(ownNamesAtom(environmentIdsKey(ids)));
  return ids.flatMap((environmentId, index) => {
    const name = names[index];
    return name ? [{ environmentId, name }] : [];
  });
}

/** Others who have a thread on screen right now, by name. Someone without a name is left out. */
export function useOtherViewers(environmentId: EnvironmentId, threadId: ThreadId): string[] {
  const own = useOwnName(environmentId);
  // One string, so only a change of viewers renders again.
  const names = useAtomValue(
    authEnvironment.accessChanges({ environmentId, input: null }),
    (result) => {
      const event = AsyncResult.getOrElse(result, () => null);
      if (event?.type !== "snapshot") return "";
      const viewers = event.payload.clientSessions.flatMap((session) => {
        // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
        const { label } = session.client;
        const here = session.connected && session.viewing?.includes(threadId);
        return here && !session.current && label !== own && isPersonName(label) ? [label] : [];
      });
      return [...new Set(viewers)].toSorted().join("\n");
    },
  );
  return names === "" ? [] : names.split("\n");
}

/** The name this person paired with on a box, or null where every signed-in account is theirs. */
export function useBoxName(): string | null {
  const ids = useConnectedEnvironmentIds();
  return useAtomValue(ownNamesAtom(environmentIdsKey(ids))).find((name) => name !== null) ?? null;
}

/**
 * Tells this person's devices and threads from others'. A machine nobody else has a name on is
 * theirs alone: its desktop app gets a new session at every start, so the session says little.
 */
export function useOwnership() {
  const { environments } = useEnvironments();
  const sessionIds = useOwnSessionIds(environments.map((environment) => environment.environmentId));
  const connectedIds = useConnectedEnvironmentIds();
  const names = useAtomValue(ownNamesAtom(environmentIdsKey(connectedIds)));
  const shared = useAtomValue(sharedListAtom(environmentIdsKey(connectedIds)));
  const nameById = new Map(connectedIds.map((id, index) => [id, names[index] ?? null]));
  const alone = new Set(connectedIds.filter((_, index) => shared[index] === false));
  return {
    ownsSession: (environmentId: EnvironmentId, session: AuthClientSession) =>
      session.current ||
      alone.has(environmentId) ||
      // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
      (session.client.label ?? null) === (nameById.get(environmentId) ?? ""),
    ownsThread: ({
      createdByClient,
      environmentId,
    }: Pick<EnvironmentThreadShell, "environmentId" | "createdByClient">) =>
      isOwnOrigin(createdByClient, {
        sessionId:
          createdByClient && sessionIds.has(createdByClient.sessionId)
            ? createdByClient.sessionId
            : null,
        name: nameById.get(environmentId) ?? null,
        alone: alone.has(environmentId),
      }),
  };
}

/** The person who started a thread; empty when only a device without a name is recorded. */
export function useStarterName(): (
  thread: Pick<EnvironmentThreadShell, "environmentId" | "createdByClient">,
) => string {
  const { ownsThread } = useOwnership();
  const own = useOwnPerson();
  return (thread) => {
    const label = thread.createdByClient?.label;
    return ownsThread(thread) ? own : isPersonName(label) ? label : "";
  };
}

export const alertScopeAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => ({
    sessionId:
      AsyncResult.getOrElse(get(environmentSession.sessionStateAtom(environmentId)), () => null)
        ?.sessionId ?? null,
    name: get(ownNameAtom(environmentId)),
    shared: get(sharedAtom(environmentId)) === true,
  })).pipe(Atom.withLabel(`web-n5-alert-scope:${environmentId}`)),
);

/** Whether an alert about a thread is for this person. Alerts live outside React. */
export const isNewsForMe = (
  registry: AtomRegistry.AtomRegistry,
  thread: Pick<EnvironmentThreadShell, "environmentId" | "createdByClient">,
  finished: boolean,
) =>
  !thread.createdByClient ||
  concernsPerson(
    thread.createdByClient,
    registry.get(alertScopeAtom(thread.environmentId)),
    finished,
  );

/** Who started a thread: another person or a schedule. Null for this person's own threads. */
export function useOtherStarter(
  environmentId: EnvironmentId,
  origin: EnvironmentThreadShell["createdByClient"],
) {
  const sessionId = useEnvironmentSessionId(environmentId);
  const name = useAtomValue(ownNameAtom(environmentId));
  const shared = useIsShared(environmentId);
  // Until the box says who this client is, every thread would look like someone else's.
  if (sessionId === null || !origin) return null;
  return isOwnOrigin(origin, { sessionId, name, alone: shared === false }) ? null : origin;
}

/** Who made the schedule that started a thread, by name. Null for this person's own schedules. */
export function useOtherScheduleMaker(
  environmentId: EnvironmentId,
  origin: EnvironmentThreadShell["createdByClient"],
): string | null {
  const taskId = scheduledTaskIdOfOrigin(origin);
  const maker = useAtomValue(scheduleMakersAtom(environmentId), (makers) =>
    taskId === null ? undefined : makers.get(taskId),
  );
  const other = useOtherStarter(environmentId, maker ?? null);
  // A schedule that another schedule's agent made has no person behind it.
  if (other === null || scheduledTaskIdOfOrigin(other) !== null) return null;
  return isPersonName(other.label) ? other.label : null;
}

/**
 * The scheduled task behind each thread: the one a task keeps sending to, or the one that
 * started it (its client origin). Maps thread keys to task titles.
 */
export function useScheduleByThread(): ReadonlyMap<string, string> {
  const lists = useScheduledTaskLists();
  const byThread = new Map<string, string>();
  for (const { environmentId, tasks } of lists) {
    for (const task of tasks ?? []) {
      if (task.threadId !== null) byThread.set(threadKey(environmentId, task.threadId), task.title);
    }
  }
  return byThread;
}

/** The schedule a thread runs for, or null when a person runs it. */
export function threadSchedule(
  thread: EnvironmentThreadShell,
  byThread: ReadonlyMap<string, string>,
): string | null {
  return (
    byThread.get(threadKey(thread.environmentId, thread.id)) ??
    (scheduledTaskIdOfOrigin(thread.createdByClient) === null
      ? null
      : (thread.createdByClient?.label ?? null))
  );
}

/** Who made the schedule a thread runs for; empty when nobody with a name is recorded. */
export function useScheduleMaker(): (thread: EnvironmentThreadShell) => string {
  const lists = useScheduledTaskLists();
  const starterName = useStarterName();
  const makers = new Map<string, string>();
  for (const { environmentId, tasks } of lists) {
    for (const task of tasks ?? []) {
      const createdByClient = task.createdByClient ?? null;
      // A schedule that another schedule's agent made has no person behind it.
      if (scheduledTaskIdOfOrigin(createdByClient) !== null) continue;
      const name = starterName({ environmentId, createdByClient });
      makers.set(threadKey(environmentId, task.id), name);
      if (task.threadId !== null) makers.set(threadKey(environmentId, task.threadId), name);
    }
  }
  return ({ environmentId, id, createdByClient }) =>
    makers.get(threadKey(environmentId, id)) ??
    makers.get(threadKey(environmentId, scheduledTaskIdOfOrigin(createdByClient) ?? "")) ??
    "";
}

/** Whose pull requests and issues are whose, from the threads behind them. */
export function useWorkOwners(): WorkOwners {
  const threads = useQuietThreadShells();
  const { ownsThread } = useOwnership();
  return collectWorkOwners(threads, (thread) => {
    const origin = thread.createdByClient;
    // Threads that older versions or outside MCP clients started carry none.
    if (!origin?.label) return null;
    if (scheduledTaskIdOfOrigin(origin) !== null) return { label: origin.label, kind: "schedule" };
    return { label: origin.label, kind: ownsThread(thread) ? "me" : "person" };
  });
}

interface ThreadCounts {
  readonly needsPerson: number;
  readonly working: number;
  readonly failed: number;
}

/**
 * Whose threads the sidebar lists: "everyone", "mine", "scheduled" or a `personOwner`. With a name
 * on a box it starts with this person's own, which colleagues' threads would push out of sight.
 */
export function useSidebarThreadOwner() {
  const named = useBoxName() !== null;
  const [stored, setOwner] = useLocalStorage("t3code.sidebarThreadOwner", "", Schema.String);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the start for the next load, where the threads show before the name is known
  useEffect(() => {
    if (named && stored === "") setOwner("mine");
  }, [named, stored, setOwner]);
  return [stored || (named ? "mine" : "everyone"), setOwner] as const;
}

const PERSON_PREFIX = "person:";

export const personOwner = (name: string) => `${PERSON_PREFIX}${name}`;

/** The name in a `personOwner`, or null for the other choices. */
export const ownerPerson = (owner: string) =>
  owner.startsWith(PERSON_PREFIX) ? owner.slice(PERSON_PREFIX.length) : null;

/** Tells the threads of the chosen owner. A person's include the runs of schedules they made. */
export function useOwnerThreads(owner: string): (thread: EnvironmentThreadShell) => boolean {
  const own = useOwnPerson();
  const starterName = useStarterName();
  const scheduleMaker = useScheduleMaker();
  const byThread = useScheduleByThread();
  const person = owner === "mine" ? own : ownerPerson(owner);
  return (thread) => {
    if (owner === "scheduled") return threadSchedule(thread, byThread) !== null;
    return person === null || starterName(thread) === person || scheduleMaker(thread) === person;
  };
}

/** Grows as boxes answer who is on them and who made their schedules, which `useOwnerThreads` needs. */
export function useOwnersLoaded(): number {
  const shared = useAtomValue(sharedListAtom(environmentIdsKey(useConnectedEnvironmentIds())));
  const lists = useScheduledTaskLists();
  return (
    shared.filter((it) => it !== null).length + lists.filter(({ tasks }) => tasks !== null).length
  );
}

/** Live threads by what they need, for the sidebar's page counts. */
export function countThreads(threads: ReadonlyArray<EnvironmentThreadShell>): ThreadCounts {
  let needsPerson = 0;
  let working = 0;
  let failed = 0;
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const status = resolveThreadListStatus(thread);
    if (status === "failed") failed += 1;
    if (NEEDS_PERSON.has(status)) needsPerson += 1;
    else if (WORKING.has(status)) working += 1;
  }
  return { needsPerson, working, failed };
}
