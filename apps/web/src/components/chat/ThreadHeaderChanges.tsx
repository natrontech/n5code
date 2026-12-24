import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { selectThreadGitRepositoryPath, useDiffPanelStore } from "~/diffPanelStore";
import { useProject, useQuietThreadShell } from "~/state/entities";
import { filesystemEnvironment } from "~/state/filesystem";
import { useIsShared } from "~/state/n5";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { vcsEnvironment } from "~/state/vcs";
import ThreadGitActionsControl from "../GitActionsControl";
import { resolveChangesTotals } from "../GitActionsControl.logic";
import { DiffStatLabel } from "./DiffStatLabel";

interface ThreadChangesProps {
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string;
}

/** The lines a thread's agent changed, or null when there are none. */
function useThreadChanges({ threadRef: { environmentId, threadId }, cwd }: ThreadChangesProps) {
  const shared = useIsShared(environmentId);
  const worktreePath = useQuietThreadShell({ environmentId, threadId })?.worktreePath ?? null;
  const status = useEnvironmentQuery(vcsEnvironment.status({ environmentId, input: { cwd } }));
  const totals = resolveChangesTotals(status.data);
  // On a box, changes in a project's own folder can be anyone's.
  if (
    (shared !== false && worktreePath === null) ||
    !totals ||
    totals.insertions + totals.deletions === 0
  )
    return null;
  return totals;
}

/**
 * Whether the diff can only show the thread's own folder. With several repositories the thread
 * details commit each one; below the diff, the button could take another than the one shown.
 */
function useReviewsOwnFolder(threadRef: ScopedThreadRef) {
  const { environmentId } = threadRef;
  const thread = useQuietThreadShell(threadRef);
  const project = useProject(thread && scopeProjectRef(environmentId, thread.projectId));
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const picked = useDiffPanelStore((state) => selectThreadGitRepositoryPath(state, threadRef));
  const worktreePath = thread?.worktreePath ?? null;
  const folders = useEnvironmentQuery(
    worktreePath === null
      ? null
      : filesystemEnvironment.taskFolder({ environmentId, input: { worktreePath } }),
  ).data;
  if (project === null || config === null || picked !== null) return false;
  // A thread without a project works inside a folder all of them share.
  if (isScratchProject(project, config.scratchWorkspaceRoot)) return false;
  return worktreePath === null
    ? (project.trackedFolders?.length ?? 0) === 0
    : folders?.taskFolder === null;
}

/** Natron: how much a thread's agent changed, one click from the review. */
export function ThreadHeaderChanges({
  onOpen,
  ...props
}: ThreadChangesProps & { readonly onOpen: () => void }) {
  const gt = useGT();
  const totals = useThreadChanges(props);
  if (totals === null) return null;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={gt`See what changed and comment on it`}
      render={<Button size="xs" variant="ghost" onClick={onOpen} />}
    >
      <span className="sr-only @md/thread-head:not-sr-only">
        {gt({ context: "verb, look at the changes" })`Review`}
      </span>
      <DiffStatLabel layout="inline" additions={totals.insertions} deletions={totals.deletions} />
    </SharedTooltipTrigger>
  );
}

/** Natron: what comes after the review, right below the code: commit, push and pull request. */
export function ReviewNextStep({
  name,
  workspaceMutationId,
  ...props
}: ThreadChangesProps & { readonly name: string; readonly workspaceMutationId: string | null }) {
  const ownFolder = useReviewsOwnFolder(props.threadRef);
  if (useThreadChanges(props) === null || !ownFolder) return null;
  return (
    <div className="flex shrink-0 justify-end border-t border-border/60 p-2">
      <div className="min-w-56 max-w-full rounded-lg border border-border">
        <ThreadGitActionsControl
          showChanges={false}
          gitCwd={props.cwd}
          name={name}
          workspaceMutationId={workspaceMutationId}
          activeThreadRef={props.threadRef}
        />
      </div>
    </div>
  );
}
