import { connectionAtomRuntime } from "../connection/runtime";
import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { ORCHESTRATION_V2_WS_METHODS } from "@t3tools/contracts/orchestrationV2";
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import {
  type AuthAccessSnapshot,
  type AuthClientSession,
  EnvironmentAuthorizationError,
} from "@t3tools/contracts/auth";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import {
  concernsPerson,
  isOwnOrigin,
  isPersonName,
  personBehind,
  scheduledTaskIdOfOrigin,
} from "@t3tools/shared/scheduleOrigin";
import * as Cause from "effect/Cause";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { useGT } from "gt-react";
import { useEffect } from "react";

import { type MissingMark, missingMarks, newestMarks } from "../components/team/markStyle";
import { collectWorkOwners, type WorkOwners } from "../components/team/workOwners";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { authEnvironment } from "./auth";
import { useQuietThreadShells } from "./entities";
import { environmentAtomList, environmentIdsKey } from "./environmentAtomList";
import { useEnvironments } from "./environments";
import { environmentServerConfigsAtom, serverEnvironment } from "./server";
import { environmentSession, useEnvironmentSessionId, useOwnSessionIds } from "./session";
import { sourceControlEnvironment } from "./sourceControl";
import { useAtomCommand } from "./use-atom-command";

// Natron: what the team pages and the sidebar counts read, shared so each stream opens once.

const scheduledTasksAtom = environmentAtomList("web-n5-scheduled-tasks", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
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

/** What a thread needs now. Nobody has to act on a settled one, or on a failure its owner has seen. */
export function currentStatus(thread: EnvironmentThreadShell): ThreadListStatus {
  const status = resolveThreadListRowStatus(thread);
  return thread.settledAt !== null && NEEDS_PERSON.has(status) ? "ready" : status;
}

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

const marksAtom = Atom.make((get) =>
  newestMarks(
    [...get(environmentServerConfigsAtom).values()].map(({ settings }) => settings.peopleMarks),
  ),
).pipe(Atom.withLabel("web-n5-people-marks"));

/** How a person styled their mark, on whichever connected box they did it last. */
export const useMarkStyle = (name: string) => useAtomValue(marksAtom, (marks) => marks.get(name));

/** This person's marks to carry to other boxes, as one string: it changes only when they do. */
const missingOwnMarksAtom = Atom.make((get) =>
  JSON.stringify(
    missingMarks(
      [...get(environmentServerConfigsAtom)].map(([environmentId, { settings }]) => ({
        environmentId,
        name: get(ownNameAtom(environmentId)),
        marks: settings.peopleMarks,
      })),
    ),
  ),
).pipe(Atom.withLabel("web-n5-missing-own-marks"));

/** Brings this person's mark to a box added later, or one that was away when they changed it. */
export function useOwnMarkEverywhere() {
  const missing = useAtomValue(missingOwnMarksAtom);
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Boxes don't know each other, so whoever is connected to both writes the newest mark to the one that lacks it.
  useEffect(() => {
    for (const { environmentId, name, mark } of JSON.parse(missing) as MissingMark[]) {
      void save({ environmentId, input: { patch: { peopleMarks: { [name]: mark } } } });
    }
  }, [missing, save]);
}

/** Where this person has a name, with it: every place that shows them to others. */
export function useOwnNames(): { environmentId: EnvironmentId; name: string }[] {
  const ids = useConnectedEnvironmentIds();
  const names = useAtomValue(ownNamesAtom(environmentIdsKey(ids)));
  return ids.flatMap((environmentId, index) => {
    const name = names[index];
    return name ? [{ environmentId, name }] : [];
  });
}

/** Another person's name on a session, or null for this person's and for one without a name. */
function otherName(session: AuthClientSession, own: string | null): string | null {
  // oxlint-disable-next-line t3code/no-rpc-permission-bypass -- pairing metadata, not an environment RPC client
  const { label } = session.client;
  return !session.current && label !== own && isPersonName(label) ? label : null;
}

/** Others with a name on a box, once each. Someone without a name is left out. */
function useOtherNames(
  environmentId: EnvironmentId,
  include: (session: AuthClientSession) => boolean,
): string[] {
  const own = useOwnName(environmentId);
  // One string, so only a change of names renders again.
  const names = useAtomValue(
    authEnvironment.accessChanges({ environmentId, input: null }),
    (result) => {
      const event = AsyncResult.getOrElse(result, () => null);
      if (event?.type !== "snapshot") return "";
      const others = event.payload.clientSessions.flatMap((session) => {
        const name = otherName(session, own);
        return name !== null && include(session) ? [name] : [];
      });
      return [...new Set(others)].toSorted().join("\n");
    },
  );
  return names === "" ? [] : names.split("\n");
}

/** Whether there is anyone on a box to ask for a look. Menus are built outside React. */
export const hasColleagueAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const event = AsyncResult.getOrElse(
      get(authEnvironment.accessChanges({ environmentId, input: null })),
      () => null,
    );
    const own = get(ownNameAtom(environmentId));
    return (
      event?.type === "snapshot" &&
      event.payload.clientSessions.some((session) => otherName(session, own) !== null)
    );
  }).pipe(Atom.withLabel(`web-n5-has-colleague:${environmentId}`)),
);

/** Others who have a thread on screen right now, by name. */
export const useOtherViewers = (environmentId: EnvironmentId, threadId: ThreadId) =>
  useOtherNames(
    environmentId,
    (session) => session.connected && session.viewing?.includes(threadId) === true,
  );

/** Everyone else who works on a box, by name, connected or not. */
export const useColleagues = (environmentId: EnvironmentId) =>
  useOtherNames(environmentId, () => true);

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

/**
 * The person behind a thread: who started it, or made the schedule that did. Empty when nobody
 * with a name is recorded.
 */
export function useStarterName(): (
  thread: Pick<EnvironmentThreadShell, "environmentId" | "createdByClient">,
) => string {
  const { ownsThread } = useOwnership();
  const own = useOwnPerson();
  return ({ environmentId, createdByClient }) => {
    const person = personBehind(createdByClient) ?? null;
    if (ownsThread({ environmentId, createdByClient: person })) return own;
    return isPersonName(person?.label) ? person.label : "";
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

/** Who a thread asks to look at it, when that is this person. For alerts and the inbox. */
export const lookRequestForMe = (
  thread: Pick<EnvironmentThreadShell, "lookRequest">,
  own: { readonly name: string | null },
) => (thread.lookRequest && thread.lookRequest.to === own.name ? thread.lookRequest : null);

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

/**
 * Whether someone else is behind a thread. Escape often means "close this", so the shortcut
 * leaves their agent alone; the Stop button still stops it.
 */
export const useIsOthersThread = (
  environmentId: EnvironmentId,
  origin: EnvironmentThreadShell["createdByClient"],
) => useOtherStarter(environmentId, personBehind(origin) ?? null) !== null;

/** Who is behind a schedule's run, by name: whoever started it by hand, or made the schedule. */
export function useOtherScheduleMaker(
  environmentId: EnvironmentId,
  origin: EnvironmentThreadShell["createdByClient"],
): string | null {
  const label = useOtherStarter(environmentId, origin?.startedBy ?? origin?.maker ?? null)?.label;
  return isPersonName(label) ? label : null;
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

const codeHostsAtom = environmentAtomList("web-n5-code-hosts", (environmentId) =>
  sourceControlEnvironment.discovery({ environmentId, input: {} }),
);

/**
 * The logins that are this person on GitHub and GitLab, in lower case: on a box the name they
 * paired with, since its accounts are everyone's; elsewhere the accounts signed in there.
 */
export function useOwnLogins(): ReadonlySet<string> {
  const boxName = useBoxName();
  const ids = useConnectedEnvironmentIds();
  const results = useAtomValue(codeHostsAtom(boxName === null ? environmentIdsKey(ids) : ""));
  if (boxName !== null) return new Set([boxName.toLowerCase()]);
  return new Set(
    results.flatMap((result) =>
      (AsyncResult.getOrElse(result, () => null)?.sourceControlProviders ?? []).flatMap(
        ({ auth }) => (Option.isSome(auth.account) ? [auth.account.value.toLowerCase()] : []),
      ),
    ),
  );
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
  const byThread = useScheduleByThread();
  const person = owner === "mine" ? own : ownerPerson(owner);
  return (thread) => {
    if (owner === "scheduled") return threadSchedule(thread, byThread) !== null;
    return person === null || starterName(thread) === person;
  };
}

/** Grows as boxes answer who is on them, which `useOwnerThreads` needs. */
export function useOwnersLoaded(): number {
  const shared = useAtomValue(sharedListAtom(environmentIdsKey(useConnectedEnvironmentIds())));
  return shared.filter((it) => it !== null).length;
}

/** Live threads by what they need, for the sidebar's page counts. */
export function countThreads(threads: ReadonlyArray<EnvironmentThreadShell>): ThreadCounts {
  let needsPerson = 0;
  let working = 0;
  let failed = 0;
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const status = currentStatus(thread);
    if (status === "failed") failed += 1;
    if (NEEDS_PERSON.has(status)) needsPerson += 1;
    else if (WORKING.has(status)) working += 1;
  }
  return { needsPerson, working, failed };
}

/** Natron: the last words of a thread's run. `threadTitles` shares one request that can't ask for them. */
export const lastRepliesQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:n5:last-replies",
  tag: ORCHESTRATION_V2_WS_METHODS.getThreadTitles,
  staleTimeMs: 60_000,
  idleTtlMs: 60_000,
});
