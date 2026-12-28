import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { UpkeepAction, UpkeepJob } from "@t3tools/contracts/upkeep";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { toastManager } from "~/components/ui/toast";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useScratchProject } from "~/hooks/useScratchProject";
import { readProjects } from "~/state/entities";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

/** Starts a job, or holds and releases the schedules of a box. */
export function useActOnUpkeep(environmentId: EnvironmentId, onDone: () => void) {
  const gt = useGT();
  const m = useMessages();
  const [pending, setPending] = useState(false);
  const run = useAtomCommand(serverEnvironment.actOnUpkeep, { reportFailure: false });
  const act = async (input: UpkeepAction) => {
    setPending(true);
    const result = await run({ environmentId, input });
    setPending(false);
    onDone();
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    toastManager.add({
      type: "error",
      title:
        input.type === "run"
          ? gt`Could not start the job`
          : input.type === "pause"
            ? gt`Could not pause the schedules`
            : gt`Could not resume the schedules`,
      description:
        thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
    });
  };
  return { act, pending };
}

/** Opens a new thread on the box with the failed job as its task. The person still sends it. */
export function useFixWithAgent() {
  const { openScratchProject } = useScratchProject();
  const handleNewThread = useNewThreadHandler();
  return async (environmentId: EnvironmentId, folder: string | undefined, job: UpkeepJob) => {
    const project =
      readProjects().find(
        (candidate) =>
          candidate.environmentId === environmentId && candidate.workspaceRoot === folder,
      ) ?? (await openScratchProject(environmentId));
    if (project === null) return;
    await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
      prompt: job.fixPrompt ?? "",
    });
  };
}
