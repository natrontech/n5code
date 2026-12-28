import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { ArchiveIcon, Trash2Icon } from "lucide-react";

import { isElectron } from "~/env";
import { useThreadActions } from "~/hooks/useThreadActions";
import { useOwnName } from "~/state/n5";
import { PageEmptyState } from "../PageEmptyState";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

/**
 * Natron: what an archived or deleted thread shows in its place, for whoever has it open or
 * follows a link to it. Unarchived, the thread is back at the same address.
 */
export function ClosedThread(props: {
  readonly threadRef: ScopedThreadRef;
  /** Null when it is deleted, or never was. */
  readonly archived: Pick<
    OrchestrationV2ThreadProjection["thread"],
    "title" | "createdByClient"
  > | null;
}) {
  const { threadRef, archived } = props;
  const gt = useGT();
  const { unarchiveThread } = useThreadActions();
  const ownName = useOwnName(threadRef.environmentId);
  // No name means its owner archived it, or the box did because it was old.
  const by = archived?.createdByClient?.putAwayBy;

  const unarchive = async () => {
    const result = await unarchiveThread(threadRef);
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    toastManager.add({
      type: "error",
      title: gt`Failed to unarchive thread`,
      description: error instanceof Error ? error.message : gt`An error occurred.`,
    });
  };

  return (
    // Whoever archives or deletes it moves on right away and shouldn't see this flash by.
    <div className="flex h-full flex-col transition-opacity delay-300 duration-150 ease-out starting:opacity-0 motion-reduce:duration-0">
      <WorkspacePageHeader electron={isElectron} />
      <PageEmptyState
        className="my-auto px-6 pb-20"
        icon={archived ? <ArchiveIcon /> : <Trash2Icon />}
        title={
          archived === null
            ? gt`This thread is no longer available`
            : by === undefined || by === ownName
              ? gt`This thread was archived`
              : gt`${{ name: by }} archived this thread`
        }
        description={
          archived === null ? gt`It was deleted, or the link isn't complete.` : archived.title
        }
      >
        <div className="flex gap-2">
          {archived ? (
            <Button size="sm" onClick={() => void unarchive()}>
              {gt`Unarchive`}
            </Button>
          ) : null}
          <Button size="sm" variant="outline" render={<Link to="/" />}>
            <T>New thread</T>
          </Button>
        </div>
      </PageEmptyState>
    </div>
  );
}
