import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { SourceControlProviderInfo } from "@t3tools/contracts/sourceControl";

import { useEnvironmentQuery } from "~/state/query";
import { sourceControlEnvironment } from "~/state/sourceControl";
import { CodeHostSignInButton, codeHostToSignIn } from "../connectors/CodeHostSignIn";

/** Natron: while the machine has no account on the host this checkout pushes to. */
export function ThreadDetailsSignIn(props: {
  readonly environmentId: EnvironmentId;
  readonly provider: SourceControlProviderInfo;
}) {
  const { environmentId, provider } = props;
  const publicHost = sourceControlClients.get(provider.kind).publicHost ?? `${provider.kind}.com`;
  // The sign-in is for the public host, so a self-hosted one is set up in Settings.
  const kind = provider.baseUrl.endsWith(`//${publicHost}`)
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
      inThreadDetails
    />
  );
}
