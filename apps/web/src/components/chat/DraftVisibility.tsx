import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { UsersIcon } from "lucide-react";

import { ConnectorSignInHint } from "~/components/connectors/ConnectorSignInHint";
import { useEnvironment } from "~/state/environments";
import { useIsShared } from "~/state/n5";

/**
 * Natron: a box is shared, so say who sees a thread before it starts. A machine nobody paired with
 * by name is this person's own and needs no line.
 */
export function DraftVisibility(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const shared = useIsShared(props.environmentId);
  const environment = useEnvironment(props.environmentId);
  if (!shared || environment === null) return null;
  return (
    <>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <UsersIcon aria-hidden className="size-3.5 shrink-0" />
        {gt`Everyone on ${{ box: environment.label }} can see this thread`}
      </p>
      <ConnectorSignInHint environmentId={props.environmentId} />
    </>
  );
}
