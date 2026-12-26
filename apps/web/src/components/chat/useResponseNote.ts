import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2TurnItem } from "@t3tools/contracts/orchestrationV2";
import { useGT } from "gt-react";

import { useOtherStarter } from "../../state/n5";

/** Natron: how an agent's request ended, with a name when a colleague answered it. */
export function useResponseNote(
  environmentId: EnvironmentId,
  item: OrchestrationV2TurnItem | undefined,
): string | null {
  const gt = useGT();
  const decided = item?.type === "approval_request" ? item.response : undefined;
  const origin =
    item?.type === "user_input_request" ? item.questionAnswer?.answeredBy : decided?.by;
  const name = useOtherStarter(environmentId, origin)?.label;
  if (!decided) return name ? gt`answered by ${{ name }}` : null;
  if (decided.decision === "decline" || decided.decision === "cancel") {
    return name ? gt`declined by ${{ name }}` : gt`declined`;
  }
  return name ? gt`approved by ${{ name }}` : gt`approved`;
}
