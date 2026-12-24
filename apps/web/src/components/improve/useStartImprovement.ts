import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  clampManagedRuntimeMode,
  type EnvironmentId,
  PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
  type ThreadId,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import { useGT, useMessages } from "gt-react";

import { APP_VERSION } from "~/branding";
import { toastManager } from "~/components/ui/toast";
import { readFileAsDataUrl } from "~/lib/imageCompression";
import { newMessageId, newThreadId } from "~/lib/utils";
import { resolveProjectDefaultProviderModelSelection } from "~/providerInstances";
import { useEnvironments, usePrimaryEnvironmentId } from "~/state/environments";
import { useProjects } from "~/state/entities";
import { environmentServerConfigsAtom } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { improvePrompt, isN5Project, shortVersion } from "./improvements";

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

const firstLine = (text: string) => (text.split("\n")[0] ?? text).slice(0, 120);

export const isTooLarge = (file: File) => file.size > PROVIDER_SEND_TURN_MAX_IMAGE_BYTES;

/** Starts a thread in a worktree of N5's source. Resolves to it, or to null when it did not start. */
export function useStartImprovement() {
  const gt = useGT();
  const messages = useMessages();
  const configs = useAtomValue(environmentServerConfigsAtom);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  return async (input: {
    readonly project: EnvironmentProject;
    readonly text: string;
    readonly images: ReadonlyArray<File>;
    readonly plan: boolean;
  }): Promise<{ environmentId: EnvironmentId; threadId: ThreadId } | null> => {
    const { project, text, images } = input;
    const { environmentId } = project;
    const config = configs.get(environmentId);
    const fail = (description: string) => {
      toastManager.add({ type: "error", title: gt`Could not start thread`, description });
      return null;
    };
    if (config === undefined) return fail(gt`An error occurred.`);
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
    if (selection === null) return fail(gt`No agent is signed in on this box.`);
    const mode = settings.defaultRuntimeMode;
    const runtimeMode = clampManagedRuntimeMode(config.managedPolicy, mode) ?? mode;
    const interactionMode = input.plan ? ("plan" as const) : ("default" as const);
    const title = firstLine(text);
    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const box = shortVersion(config.environment.serverVersion);
    const result = await startTurn({
      environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: improvePrompt(text, shortVersion(APP_VERSION), box),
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
        modelSelection: selection,
        titleSeed: title,
        runtimeMode,
        interactionMode,
        bootstrap: {
          createThread: {
            projectId: project.id,
            title,
            modelSelection: selection,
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
    if (isAtomCommandInterrupted(result)) return null;
    return fail(
      thrownErrorMessage(squashAtomCommandFailure(result), messages) ?? gt`An error occurred.`,
    );
  };
}
