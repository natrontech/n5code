import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { useState } from "react";

import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";
import { ThreadDetailsControl } from "./ThreadDetailsControl";

/** Natron: makes a colleague's thread yours, such as when they are away. */
export function TakeOverThread(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const [pending, setPending] = useState(false);
  const updateThread = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const takeOver = async () => {
    setPending(true);
    const result = await updateThread({
      environmentId: props.environmentId,
      input: { threadId: props.threadId, takeOver: true },
    });
    setPending(false);
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    toastManager.add({
      type: "error",
      title: gt`Could not take over the thread`,
      description: error instanceof Error ? error.message : gt`An error occurred.`,
    });
  };
  return (
    <SharedTooltipTrigger
      label={gt`You get its alerts, and its agent uses your connectors.`}
      render={
        <ThreadDetailsControl
          part="meta"
          tone="primary"
          disabled={pending}
          onClick={() => void takeOver()}
        />
      }
    >
      {gt`Take over`}
    </SharedTooltipTrigger>
  );
}
