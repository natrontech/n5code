import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { T, useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { selectThreadGitRepositoryPath, useDiffPanelStore } from "~/diffPanelStore";
import { useProject, useQuietThreadShell } from "~/state/entities";
import { filesystemEnvironment } from "~/state/filesystem";
import { useIsShared } from "~/state/n5";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { vcsEnvironment } from "~/state/vcs";
import ThreadGitActionsControl, { GitActionsControl } from "../GitActionsControl";
import { resolveChangesTotals } from "../GitActionsControl.logic";
import { DiffStatLabel } from "./DiffStatLabel";
import { reviewFolders, reviewOf } from "./threadReview";

interface ThreadChangesProps {
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string;
}

/** The changed lines of several folders on one machine, in the order of the key. */
const folderTotalsAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    const [environmentId, ...cwds] = key.split("\0") as [EnvironmentId, ...string[]];
    return cwds.map((cwd) =>
      resolveChangesTotals(
        AsyncResult.getOrElse(
          get(vcsEnvironment.status({ environmentId, input: { cwd } })),
          () => null,
        ),
      ),
    );
  }).pipe(Atom.withLabel(`web-review-folder-totals:${key}`)),
);

/** What a thread's agent changed, in its own folder and in each repository it has a worktree of. */
function useThreadReview({ threadRef, cwd }: ThreadChangesProps) {
  const { environmentId } = threadRef;
  const shared = useIsShared(environmentId);
  const worktreePath = useQuietThreadShell(threadRef)?.worktreePath ?? null;
  const picked = useDiffPanelStore((state) => selectThreadGitRepositoryPath(state, threadRef));
  const taskFolder = useEnvironmentQuery(
    worktreePath === null
      ? null
      : filesystemEnvironment.taskFolder({ environmentId, input: { worktreePath } }),
  ).data?.taskFolder;
  // On a box, changes in a project's own folder can be anyone's.
  const folders =
    shared !== false && worktreePath === null ? [] : reviewFolders(cwd, taskFolder ?? null);
  const totals = useAtomValue(
    folderTotalsAtom([environmentId, ...folders.map((folder) => folder.cwd)].join("\0")),
  );
  return { ...reviewOf(folders, totals, picked), picked, worktreePath, taskFolder };
}

/**
 * Whether the diff can only show the thread's own folder. A project that tracks folders without a
 * worktree of each shares them with other threads, so nothing is committed from its review.
 */
function useReviewsOwnFolder(
  threadRef: ScopedThreadRef,
  { picked, worktreePath, taskFolder }: ReturnType<typeof useThreadReview>,
) {
  const { environmentId } = threadRef;
  const thread = useQuietThreadShell(threadRef);
  const project = useProject(thread && scopeProjectRef(environmentId, thread.projectId));
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  if (project === null || config === null || picked !== null) return false;
  // A thread without a project works inside a folder all of them share.
  if (isScratchProject(project, config.scratchWorkspaceRoot)) return false;
  return worktreePath === null
    ? (project.trackedFolders?.length ?? 0) === 0
    : taskFolder === null || taskFolder?.projectIsWorktree === true;
}

/** Natron: how much a thread's agent changed, one click from the review. */
export function ThreadHeaderChanges({
  onOpen,
  ...props
}: ThreadChangesProps & { readonly onOpen: () => void }) {
  const gt = useGT();
  const { changed, shown, insertions, deletions } = useThreadReview(props);
  const first = shown ?? changed[0];
  if (first === undefined) return null;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={gt`See what changed and comment on it`}
      render={
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            useDiffPanelStore.getState().selectGitRepository(props.threadRef, first.repositoryPath);
            onOpen();
          }}
        />
      }
    >
      <span className="sr-only @md/thread-head:not-sr-only">
        {gt({ context: "verb, look at the changes" })`Review`}
      </span>
      <DiffStatLabel layout="inline" additions={insertions} deletions={deletions} />
    </SharedTooltipTrigger>
  );
}

/**
 * Natron: what comes after the review, right below the code: the other repositories the agent
 * changed, and commit, push and pull request for the one on screen.
 */
export function ReviewNextStep({
  name,
  workspaceMutationId,
  ...props
}: ThreadChangesProps & { readonly name: string; readonly workspaceMutationId: string | null }) {
  const { threadRef } = props;
  const review = useThreadReview(props);
  const ownFolder = useReviewsOwnFolder(threadRef, review);
  const { changed, shown } = review;
  const others = changed.filter((folder) => folder !== shown);
  const commits = shown !== undefined && (shown.repositoryPath !== null || ownFolder);
  if (others.length === 0 && !commits) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border/60 p-2">
      {others.length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
          <span className="ps-1">
            <T>Also changed:</T>
          </span>
          {others.map((folder) => (
            <Button
              key={folder.cwd}
              size="xs"
              variant="ghost"
              className="min-w-0 max-w-full"
              onClick={() =>
                useDiffPanelStore.getState().selectGitRepository(threadRef, folder.repositoryPath)
              }
            >
              <span className="min-w-0 truncate">{folder.name ?? name}</span>
              <DiffStatLabel
                layout="inline"
                additions={folder.insertions}
                deletions={folder.deletions}
              />
            </Button>
          ))}
        </div>
      ) : null}
      {commits ? (
        <div className="ms-auto min-w-56 max-w-full rounded-lg border border-border">
          {shown.repositoryPath === null ? (
            <ThreadGitActionsControl
              showChanges={false}
              gitCwd={shown.cwd}
              name={name}
              workspaceMutationId={workspaceMutationId}
              activeThreadRef={threadRef}
            />
          ) : (
            <GitActionsControl
              key={shown.cwd}
              showChanges={false}
              target={{
                key: shown.repositoryPath,
                cwd: shown.cwd,
                name: shown.name ?? shown.repositoryPath,
              }}
              threadRef={threadRef}
              owner={{ threadId: threadRef.threadId }}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
