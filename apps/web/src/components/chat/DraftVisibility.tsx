import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { UsersIcon } from "lucide-react";

import { ConnectorSignInHint } from "~/components/connectors/ConnectorSignInHint";
import { useEnvironment } from "~/state/environments";
import { useOwnName } from "~/state/n5";

/**
 * Natron: a box is shared, so say who sees a thread before it starts. An environment this person
 * didn't pair with by name is their own machine and needs no line.
 */
export function DraftVisibility(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const environment = useEnvironment(props.environmentId);
  if (ownName === null || environment === null) return null;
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
