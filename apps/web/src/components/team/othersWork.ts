import {
  type EnvironmentThreadShell,
  threadRuntimeIsActive,
} from "@t3tools/client-runtime/state/models";
import type { AuthClientSession } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  ProviderInstanceConfig,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import { isOwnOrigin, isPersonName, personBehind } from "@t3tools/shared/scheduleOrigin";
import * as Equal from "effect/Equal";
import { msg } from "gt-react";

import { requestConfirmDialog } from "../../confirmDialog";
import type { MessageResolver } from "../../i18n/messages";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { alertScopeAtom } from "../../state/n5";

// Natron: a box is shared, so a delete question names the colleagues whose work goes with it.

interface Work {
  readonly environmentId: EnvironmentId;
  readonly createdByClient?: Parameters<typeof personBehind>[0];
}

const scopeOf = (environmentId: EnvironmentId) =>
  appAtomRegistry.get(alertScopeAtom(environmentId));

/** The people other than this one behind threads or schedules, each once. */
export function otherOwners(
  work: readonly Work[],
  own: (environmentId: EnvironmentId) => ReturnType<typeof scopeOf> = scopeOf,
): string[] {
  const names = work.flatMap(({ environmentId, createdByClient }) => {
    const person = personBehind(createdByClient);
    if (!person || !isPersonName(person.label)) return [];
    const scope = own(environmentId);
    return !scope.shared || isOwnOrigin(person, scope) ? [] : [person.label];
  });
  return [...new Set(names)].toSorted();
}

/** What the question about one thread or schedule adds. Empty when it is this person's. */
export function notYoursLines(work: Work, m: MessageResolver): string[] {
  return otherOwners([work]).map((name) => m(msg`It belongs to ${{ name }}, who loses it too.`));
}

/** What the question about archiving a thread adds. Empty when it is this person's. */
export function notYoursToArchiveLines(work: Work, m: MessageResolver): string[] {
  return otherOwners([work]).map((name) =>
    m(msg`It belongs to ${{ name }} and leaves their list too.`),
  );
}

/** What the question about several threads, or a project with its threads, adds. */
export function othersThreadsLines(threads: readonly Work[], m: MessageResolver): string[] {
  const names = otherOwners(threads).join(", ");
  return names === "" ? [] : [m(msg`This deletes threads of ${{ names }}.`)];
}

/** What the question about signing clients out adds. Empty when they are this person's. */
export function signedOutLines(
  environmentId: EnvironmentId,
  clients: ReadonlyArray<Pick<AuthClientSession, "sessionId" | "client">>,
  m: MessageResolver,
): string[] {
  const names = otherOwners(
    clients.map(({ sessionId, client }) => ({
      environmentId,
      createdByClient: { sessionId, label: client.label ?? "" },
    })),
  ).join(", ");
  return names === "" ? [] : [m(msg`This signs out ${{ names }}. They have to connect again.`)];
}

// What restarts a provider: not its look, nor its own models, which let running agents finish.
const runtimeOf = ({
  displayName: _name,
  accentColor: _color,
  usageAccess: _usage,
  config,
  ...runtime
}: ProviderInstanceConfig) => {
  const { customModels: _models, ...rest } = (config ?? {}) as Record<string, unknown>;
  return { ...runtime, config: rest };
};

/** What an edit of a provider that restarts it adds: whose agents work with it right now. */
export function stoppedAgentsLines(
  threads: ReadonlyArray<
    Pick<EnvironmentThreadShell, "environmentId" | "createdByClient" | "runtime">
  >,
  target: { readonly environmentId: EnvironmentId; readonly instanceId: ProviderInstanceId },
  edit: { readonly previous: ProviderInstanceConfig; readonly next: ProviderInstanceConfig },
  m: MessageResolver,
  own = scopeOf,
): string[] {
  if (Equal.equals(runtimeOf(edit.previous), runtimeOf(edit.next))) return [];
  const working = threads.filter(
    ({ environmentId, runtime }) =>
      environmentId === target.environmentId &&
      runtime?.providerInstanceId === target.instanceId &&
      threadRuntimeIsActive(runtime),
  );
  const names = otherOwners(working, own).join(", ");
  return names === "" ? [] : [m(msg`This stops the agents of ${{ names }}.`)];
}

/** What a question about something the whole box uses adds. Empty on one's own machine. */
export const everyoneLosesLines = (
  environmentId: EnvironmentId,
  m: MessageResolver,
  own = scopeOf,
): string[] => (own(environmentId).shared ? [m(msg("Everyone on this box loses it."))] : []);

/** Asks before the whole box moves to another account. One's own machine isn't asked. */
export async function confirmNewAccountForEveryone(
  environmentId: EnvironmentId,
  names: { readonly provider: string; readonly box: string },
  m: MessageResolver,
): Promise<boolean> {
  if (!scopeOf(environmentId).shared) return true;
  const question = [
    m(
      msg`Change the ${{ provider: names.provider }} account of everyone on ${{ box: names.box }}?`,
    ),
    m(
      msg(
        "All threads and schedules there go on with the account you sign in with. Use the box's own account, not yours.",
      ),
    ),
  ];
  return (await requestConfirmDialog(question.join("\n"))) ?? false;
}

/** Asks before a click takes something from the whole box. One's own machine isn't asked. */
export async function confirmForEveryone(
  environmentId: EnvironmentId,
  question: readonly string[],
  m: MessageResolver,
): Promise<boolean> {
  const lines = everyoneLosesLines(environmentId, m);
  if (lines.length === 0) return true;
  return (
    (await requestConfirmDialog([...question, ...lines].join("\n"), { variant: "destructive" })) ??
    false
  );
}
