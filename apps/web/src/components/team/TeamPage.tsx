import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { AuthAccessStreamEvent, AuthClientSession } from "@t3tools/contracts";
import { Link } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { T, useGT, Var } from "gt-react";
import type { ReactNode } from "react";

import { resolveThreadStatusPresentation } from "~/components/sidebar/SidebarThreadRow";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Badge } from "~/components/ui/badge";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { authEnvironment } from "~/state/auth";
import { useQuietThreadShells } from "~/state/entities";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { useEnvironments } from "~/state/environments";

const accessListAtom = environmentAtomList("web-team-access", (environmentId) =>
  authEnvironment.accessChanges({ environmentId, input: null }),
);

const WORKING: ReadonlySet<ThreadListStatus> = new Set(["preparing", "working"]);
const NEEDS_PERSON: ReadonlySet<ThreadListStatus> = new Set([
  "approval",
  "input",
  "action",
  "request",
  "failed",
  "limited",
]);

interface ActiveThread {
  readonly thread: EnvironmentThreadShell;
  readonly status: ThreadListStatus;
}

/** Who is connected and who works on what, across every environment this client knows. */
export function TeamPage() {
  const gt = useGT();
  const { environments } = useEnvironments();
  const connected = environments.filter(
    (environment) => environment.connection.phase === "connected",
  );
  const accessResults = useAtomValue(
    accessListAtom(environmentIdsKey(connected.map((environment) => environment.environmentId))),
  );
  const labelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const threads = useQuietThreadShells();
  const active: ActiveThread[] = threads.flatMap((thread) => {
    const status = resolveThreadListStatus(thread);
    return WORKING.has(status) || NEEDS_PERSON.has(status) ? [{ thread, status }] : [];
  });
  const needsPerson = active.filter((entry) => NEEDS_PERSON.has(entry.status));
  const working = active.filter((entry) => WORKING.has(entry.status));
  const byPerson = new Map<string, ActiveThread[]>();
  for (const entry of working) {
    const key = entry.thread.createdByClient?.label ?? "";
    byPerson.set(key, [...(byPerson.get(key) ?? []), entry]);
  }

  return (
    <SidebarInset
      {...workspaceAreaProps("team", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt`Team breadcrumb`}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">
                <T context="page title: who is connected and working">Team</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="wide" className="min-h-full gap-8">
            {needsPerson.length > 0 ? (
              <TeamSection title={gt`Needs a person`}>
                <SettingsGroup>
                  {needsPerson.map((entry) => (
                    <ThreadLine
                      key={`${entry.thread.environmentId}:${entry.thread.id}`}
                      entry={entry}
                      environmentLabel={labelById.get(entry.thread.environmentId) ?? null}
                      showPerson
                    />
                  ))}
                </SettingsGroup>
              </TeamSection>
            ) : null}

            <TeamSection title={gt`Connected now`}>
              {connected.length === 0 ? (
                <p className="px-3 text-sm text-muted-foreground">
                  <T>No environment is connected.</T>
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {connected.map((environment, index) => (
                    <EnvironmentPeople
                      key={environment.environmentId}
                      label={environment.label}
                      result={accessResults[index]}
                    />
                  ))}
                </div>
              )}
            </TeamSection>

            <TeamSection title={gt`Working now`}>
              {working.length === 0 ? (
                <p className="px-3 text-sm text-muted-foreground">
                  <T>No agent is working right now.</T>
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[...byPerson.entries()].map(([person, entries]) => (
                    <SettingsGroup key={person}>
                      <div className="flex items-center gap-2 px-3 py-2.5">
                        <PersonMark label={person} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {person === "" ? gt`No person recorded` : person}
                        </span>
                        <span className="text-xs text-muted-foreground">{entries.length}</span>
                      </div>
                      {entries.map((entry) => (
                        <ThreadLine
                          key={`${entry.thread.environmentId}:${entry.thread.id}`}
                          entry={entry}
                          environmentLabel={labelById.get(entry.thread.environmentId) ?? null}
                        />
                      ))}
                    </SettingsGroup>
                  ))}
                </div>
              )}
              <p className="px-3 text-xs text-muted-foreground">
                <T>
                  A thread shows a person when it was started from a paired client. Schedules,
                  agents and older threads have none.
                </T>
              </p>
            </TeamSection>
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function TeamSection(props: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-3 text-xs font-medium text-muted-foreground">{props.title}</h2>
      {props.children}
    </section>
  );
}

export function PersonMark(props: { readonly label: string; readonly className?: string }) {
  const initial = props.label.trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground",
        props.className,
      )}
    >
      {initial === "" ? "·" : initial}
    </span>
  );
}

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

function EnvironmentPeople(props: {
  readonly label: string;
  readonly result: AsyncResult.AsyncResult<AuthAccessStreamEvent, unknown> | undefined;
}) {
  const gt = useGT();
  // The subscription yields stream events; its projection makes each one a full snapshot.
  const event = props.result === undefined ? null : AsyncResult.getOrElse(props.result, () => null);
  const snapshot = event?.type === "snapshot" ? event.payload : null;
  const sessions = snapshot?.clientSessions.filter((session) => session.connected) ?? [];
  const offline = (snapshot?.clientSessions.length ?? 0) - sessions.length;
  return (
    <SettingsGroup>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{props.label}</span>
        {snapshot !== null && offline > 0 ? (
          <span className="text-xs text-muted-foreground">
            {gt`${{ count: offline }} paired, offline`}
          </span>
        ) : null}
      </div>
      {props.result?._tag === "Failure" ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">
          <T>This client may not see who else is connected here.</T>
        </p>
      ) : snapshot === null ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">
          <T>Loading</T>
        </p>
      ) : (
        sessions.map((session) => {
          const label = clientMetadata(session).label;
          const name = label ?? gt`Unnamed client`;
          return (
            <div key={session.sessionId} className="flex items-center gap-2 px-3 py-2">
              <PersonMark label={label ?? ""} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {deviceText(session)}
                </span>
              </span>
              {session.current ? (
                <Badge size="sm" variant="secondary">
                  <T>You</T>
                </Badge>
              ) : null}
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />
            </div>
          );
        })
      )}
    </SettingsGroup>
  );
}

function ThreadLine(props: {
  readonly entry: ActiveThread;
  readonly environmentLabel: string | null;
  readonly showPerson?: boolean;
}) {
  const gt = useGT();
  const { thread, status } = props.entry;
  const presentation = resolveThreadStatusPresentation(gt, {
    status,
    goal: thread.goal?.status === "active",
    woke: false,
    unread: false,
  });
  const person = thread.createdByClient?.label;
  return (
    <Link
      to="/$environmentId/$threadId"
      params={{ environmentId: thread.environmentId, threadId: thread.id }}
      className="flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{thread.title}</span>
        <span className="truncate text-xs text-muted-foreground">
          {props.showPerson && person ? (
            <T>
              <Var>{person}</Var> on <Var>{props.environmentLabel ?? ""}</Var>
            </T>
          ) : (
            props.environmentLabel
          )}
        </span>
      </span>
      {presentation ? (
        <span className={cn("shrink-0 text-xs font-medium", presentation.className)}>
          {presentation.label}
        </span>
      ) : null}
    </Link>
  );
}
