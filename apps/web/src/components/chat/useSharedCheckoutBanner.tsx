import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";

import { useQuietThreadShells } from "~/state/entities";
import { useIsShared, useOwnership } from "~/state/n5";
import type { ComposerBannerStackItem } from "./ComposerBannerStack";
import { otherInCheckout } from "./sharedCheckout";

/** Natron: before a message goes to a thread whose folder a colleague's agent is changing. */
export function useSharedCheckoutBanner(
  environmentId: EnvironmentId,
  thread: EnvironmentThreadShell | null,
): ComposerBannerStackItem | null {
  const gt = useGT();
  const threads = useQuietThreadShells();
  const { ownsThread } = useOwnership();
  const shared = useIsShared(environmentId);
  if (
    !shared ||
    thread === null ||
    thread.projectId === null ||
    thread.worktreePath !== null ||
    thread.runtime?.status === "preparing"
  )
    return null;
  const project = { environmentId, projectId: thread.projectId };
  const name = otherInCheckout(threads, project, ownsThread, thread.id);
  if (name === null) return null;
  return {
    id: "shared-checkout",
    variant: "warning",
    icon: <TriangleAlertIcon aria-hidden />,
    title: gt`${{ name }} has an agent at work in this checkout`,
  };
}
