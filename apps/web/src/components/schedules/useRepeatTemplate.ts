import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";

import type { DraftState } from "~/components/settings/scheduledTasksSettings.logic";
import { useQuietThreadShell, useThreadVisibleTurnItems } from "~/state/entities";

/**
 * Natron: a new schedule that repeats a thread, with its first loaded prompt, project and model.
 * Null until the thread has loaded.
 */
export function useRepeatTemplate(
  environmentId: EnvironmentId | undefined,
  threadId: ThreadId | undefined,
): Partial<DraftState> | null {
  const ref =
    environmentId !== undefined && threadId !== undefined
      ? scopeThreadRef(environmentId, threadId)
      : null;
  const thread = useQuietThreadShell(ref);
  const items = useThreadVisibleTurnItems(ref);
  if (thread === null || items.length === 0) return null;
  // ponytail: a long thread loads its newest part, so this can be a later prompt; the form shows it.
  const first = items.find(({ item }) => item.type === "user_message")?.item;
  return {
    title: thread.title,
    prompt: first?.type === "user_message" ? first.text : "",
    projectId: thread.projectId,
    modelSelection: thread.modelSelection,
    runtimeMode: thread.runtimeMode,
    interactionMode: thread.interactionMode,
  };
}
