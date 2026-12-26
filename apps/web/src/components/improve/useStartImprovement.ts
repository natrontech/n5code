import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { PROVIDER_SEND_TURN_MAX_IMAGE_BYTES } from "@t3tools/contracts/chatAttachment";
import { clampManagedRuntimeMode } from "@t3tools/contracts/managedPolicy";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import { useGT, useMessages } from "gt-react";

import { toastManager } from "~/components/ui/toast";
import { readFileAsDataUrl } from "~/lib/imageCompression";
import { newMessageId, newThreadId } from "~/lib/utils";
import { resolveProjectDefaultProviderModelSelection } from "~/providerInstances";
import { useEnvironments, usePrimaryEnvironmentId } from "~/state/environments";
import { useProjects } from "~/state/entities";
import { firstLine, firstTurn, ideaTitle, listIdeas } from "~/state/ideas";
import { useEnvironmentQuery } from "~/state/query";
import { environmentServerConfigsAtom, serverEnvironment } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { isN5Project } from "./improvements";
import { writtenText } from "./reportDetails";

/** The connected project with N5's source: on a box if there is one, where everyone sees the work. */
export function useN5Project(): EnvironmentProject | null {
  const primary = usePrimaryEnvironmentId();
  const { environments } = useEnvironments();
  const connected = new Set(
    environments.flatMap(({ environmentId, connection }) =>
      connection.phase === "connected" ? [environmentId] : [],
    ),
  );
  const candidates = useProjects().filter(
    (project) => isN5Project(project) && connected.has(project.environmentId),
  );
  return candidates.find(({ environmentId }) => environmentId !== primary) ?? candidates[0] ?? null;
}

export const isTooLarge = (file: File) => file.size > PROVIDER_SEND_TURN_MAX_IMAGE_BYTES;

/** The agent and the rights a new thread of the project gets, else why there is none. */
function useLaunchSettings() {
  const gt = useGT();
  const configs = useAtomValue(environmentServerConfigsAtom);
  return (project: EnvironmentProject) => {
    const config = configs.get(project.environmentId);
    if (config === undefined) return { problem: gt`An error occurred.` };
    const { settings } = resolveProjectSettings(config.settings, project.id, project);
    const { selection } = resolveNewThreadModelSelection({
      defaultSelection:
        settings.defaultModelSelection ??
        resolveProjectDefaultProviderModelSelection(config.providers, config.settings, project.id),
      fallbackSelection: config.settings.fallbackModelSelection ?? null,
      providers: config.providers,
      settings: config.settings,
      projectId: project.id,
      now: Date.now(),
    });
    if (selection === null) return { problem: gt`No agent is signed in on this box.` };
    const mode = settings.defaultRuntimeMode;
    const runtimeMode = clampManagedRuntimeMode(config.managedPolicy, mode) ?? mode;
    return { problem: null, modelSelection: selection, runtimeMode };
  };
}

type Failure = Extract<AtomCommandResult<unknown, unknown>, { readonly _tag: "Failure" }>;

/** Says why something did not work, unless the person stopped it themselves. */
function useSayFailure() {
  const gt = useGT();
  const messages = useMessages();
  return (title: string, result: Failure) => {
    if (isAtomCommandInterrupted(result)) return;
    const description =
      thrownErrorMessage(squashAtomCommandFailure(result), messages) ?? gt`An error occurred.`;
    toastManager.add({ type: "error", title, description });
  };
}

/** Starts a thread in a worktree of N5's source. Resolves to it, or to null when it did not start. */
export function useStartImprovement() {
  const gt = useGT();
  const launchSettings = useLaunchSettings();
  const sayFailure = useSayFailure();
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  return async (input: {
    readonly project: EnvironmentProject;
    readonly prompt: string;
    readonly images: ReadonlyArray<File>;
    readonly plan: boolean;
  }): Promise<{ environmentId: EnvironmentId; threadId: ThreadId } | null> => {
    const { project, prompt, images } = input;
    const { environmentId } = project;
    const launch = launchSettings(project);
    if (launch.problem !== null) {
      const title = gt`Could not start thread`;
      toastManager.add({ type: "error", title, description: launch.problem });
      return null;
    }
    const { modelSelection, runtimeMode } = launch;
    const interactionMode = input.plan ? ("plan" as const) : ("default" as const);
    const title = firstLine(writtenText(prompt));
    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const result = await startTurn({
      environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: prompt,
          attachments: await Promise.all(
            images.map(async (file) => ({
              type: "image" as const,
              name: file.name,
              mimeType: file.type,
              sizeBytes: file.size,
              dataUrl: await readFileAsDataUrl(file),
            })),
          ),
        },
        modelSelection,
        titleSeed: title,
        runtimeMode,
        interactionMode,
        bootstrap: {
          createThread: {
            projectId: project.id,
            title,
            modelSelection,
            runtimeMode,
            interactionMode,
            branch: "main",
            worktreePath: null,
            createdAt,
          },
          prepareWorktree: {
            projectCwd: project.workspaceRoot,
            baseBranch: "main",
            requireWorktree: true,
            startFromOrigin: true,
          },
          runSetupScript: true,
        },
        createdAt,
      },
    });
    if (result._tag === "Success") return { environmentId, threadId };
    sayFailure(gt`Could not start thread`, result);
    return null;
  };
}

/** What waits on the box for its turn, and the schedule that works through it. */
export function useIdeas({ environmentId, id }: EnvironmentProject) {
  const { data } = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
  );
  const tasks = (data?.tasks ?? []).filter(({ projectId }) => projectId === id);
  return {
    ideas: listIdeas(tasks),
    loop: tasks.find(({ enabled, title }) => enabled && title.startsWith("Loop:")) ?? null,
  };
}

/** Whether this client may keep, move and drop ideas on the box. */
export const useMayKeepIdeas = ({ environmentId }: EnvironmentProject) =>
  useAtomValue(serverEnvironment.upsertScheduledTask.permissionAtom(environmentId));

/** Keeps, moves and drops ideas. Each resolves to whether it worked. */
export function useIdeaCommands(project: EnvironmentProject) {
  const gt = useGT();
  const { environmentId } = project;
  const launchSettings = useLaunchSettings();
  const sayFailure = useSayFailure();
  const upsert = useAtomCommand(serverEnvironment.upsertScheduledTask, { reportFailure: false });
  const remove = useAtomCommand(serverEnvironment.deleteScheduledTask, { reportFailure: false });
  const save = async (prompt: string, runAt: string, idea: ScheduledTask | null) => {
    const launch = idea ?? launchSettings(project);
    if ("problem" in launch && launch.problem !== null) {
      const title = gt`Could not keep the idea`;
      toastManager.add({ type: "error", title, description: launch.problem });
      return false;
    }
    const result = await upsert({
      environmentId,
      input: {
        ...(idea === null ? {} : { id: idea.id, requireExisting: true }),
        title: ideaTitle(writtenText(prompt)),
        prompt,
        enabled: false,
        schedule: { type: "once", runAt },
        projectId: project.id,
        workspaceStrategy: { type: "worktree", baseRef: "main", startFromOrigin: true },
        modelSelection: launch.modelSelection,
        runtimeMode: launch.runtimeMode,
        interactionMode: "default",
      },
    });
    if (result._tag === "Success") return true;
    sayFailure(gt`Could not keep the idea`, result);
    return false;
  };
  return {
    keep: (prompt: string, runAt?: string) => save(prompt, runAt ?? new Date().toISOString(), null),
    toTop: (idea: ScheduledTask, ideas: ReadonlyArray<ScheduledTask>) =>
      save(idea.prompt, firstTurn(ideas, Date.now()), idea),
    drop: async (idea: ScheduledTask) => {
      const result = await remove({ environmentId, input: { id: idea.id } });
      if (result._tag === "Success") return true;
      sayFailure(gt`Could not delete the idea`, result);
      return false;
    },
  };
}
