import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import type { EnvironmentId, SourceControlProviderInfo } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { LogInIcon } from "lucide-react";

import { useEnvironmentQuery } from "~/state/query";
import { sourceControlEnvironment } from "~/state/sourceControl";
import { CodeHostSignInButton, codeHostToSignIn } from "../connectors/CodeHostSignIn";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "./threadDetailsPanelStyles";

/** Natron: while the machine has no account on the host this checkout pushes to. */
export function ThreadDetailsSignIn(props: {
  readonly environmentId: EnvironmentId;
  readonly provider: SourceControlProviderInfo;
}) {
  const gt = useGT();
  const { environmentId, provider } = props;
  const definition = sourceControlClients.get(provider.kind);
  // The sign-in is for the public host, so a self-hosted one is set up in Settings.
  const kind = provider.baseUrl.endsWith(`//${definition.publicHost ?? `${provider.kind}.com`}`)
    ? codeHostToSignIn(provider.kind)
    : null;
  const discovery = useEnvironmentQuery(
    kind === null ? null : sourceControlEnvironment.discovery({ environmentId, input: {} }),
  );
  const host = discovery.data?.sourceControlProviders.find((item) => item.kind === kind);
  if (kind === null || host?.status !== "available" || host.auth.status !== "unauthenticated")
    return null;
  return (
    <CodeHostSignInButton
      environmentId={environmentId}
      kind={kind}
      onSignedIn={discovery.refresh}
      trigger={(trigger) => (
        <ThreadDetailsControl {...trigger}>
          <LogInIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
          <span className="truncate">{gt`Sign in to ${{ host: definition.label }} to push`}</span>
        </ThreadDetailsControl>
      )}
    />
  );
}
