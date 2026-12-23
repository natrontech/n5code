import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { OrchestrationV2ThreadProjection, ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect } from "react";

import { useThreadActions } from "~/hooks/useThreadActions";
import { useIsOthersThread, useOwnName } from "~/state/n5";
import { toastManager } from "../ui/toast";

/** Natron: an open thread closes when someone archives it, so everyone else on it hears why. */
export function ArchivedThreadNotice(props: {
  readonly threadRef: ScopedThreadRef;
  readonly thread: Pick<OrchestrationV2ThreadProjection["thread"], "title" | "createdByClient">;
}) {
  const { threadRef, thread } = props;
  const gt = useGT();
  const { unarchiveThread } = useThreadActions();
  const ownName = useOwnName(threadRef.environmentId);
  const isOthers = useIsOthersThread(threadRef.environmentId, thread.createdByClient);
  const by = thread.createdByClient?.putAwayBy;

  const show = () => {
    // No name means its owner archived it, or the box did because it was old.
    if (by === undefined ? !isOthers : ownName === null || by === ownName) return;
    const id = `archived:${threadRef.threadId}`;
    const unarchive = async () => {
      toastManager.close(id);
      const result = await unarchiveThread(threadRef, { navigate: true });
      if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt`Failed to unarchive thread`,
        description: error instanceof Error ? error.message : gt`An error occurred.`,
      });
    };
    toastManager.add({
      id,
      type: "info",
      title:
        by === undefined ? gt`This thread was archived` : gt`${{ name: by }} archived this thread`,
      description: thread.title,
      // It stays until closed: whoever is away from the screen finds an empty page otherwise.
      timeout: 0,
      ...(by === undefined
        ? {}
        : { actionProps: { children: gt`Unarchive`, onClick: () => void unarchive() } }),
    });
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- raises a toast in the toast manager, which outlives this view, before the route leaves the thread
  useEffect(show, [show]);
  return null;
}
