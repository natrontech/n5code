import type { EnvironmentId, OrchestrationV2ClientOrigin } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { useOtherStarter } from "../../state/n5";

/** Natron: names the colleague who answered an agent's question in this person's thread. */
export function AnsweredBy(props: {
  readonly environmentId: EnvironmentId;
  readonly origin: OrchestrationV2ClientOrigin;
}) {
  const gt = useGT();
  const label = useOtherStarter(props.environmentId, props.origin)?.label;
  return label ? (
    <span className="shrink-0 text-xs text-muted-foreground">
      {gt`answered by ${{ name: label }}`}
    </span>
  ) : null;
}
