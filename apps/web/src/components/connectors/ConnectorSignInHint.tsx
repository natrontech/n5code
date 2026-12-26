import { useAtomValue } from "@effect/atom-react";
import type { McpServerConfig } from "@t3tools/contracts/agentTools";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useMessages } from "gt-react";

import { McpServerIcon } from "~/components/McpServerIcon";
import { Button } from "~/components/ui/button";
import { useEnvironment } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useConnectorSignIn } from "./useConnectorSignIn";

/**
 * Natron: the connectors that wait for this person's own sign-in, offered before a thread starts.
 * Inside a thread an agent never sees them, so it can't ask.
 */
export function ConnectorSignInHint(props: { readonly environmentId: EnvironmentId }) {
  const m = useMessages();
  const servers = useEnvironment(props.environmentId)?.serverConfig?.settings.mcpServers ?? {};
  const waits = Object.values(servers).some((config) => config.enabled && config.ownAccounts);
  const allowed = useAtomValue(
    serverEnvironment.mcpGatewaySignInStart.permissionAtom(props.environmentId),
  );
  // The list asks every server, so only a box that has such a connector pays for it.
  const listed = useEnvironmentQuery(
    waits && allowed
      ? serverEnvironment.mcpGatewayServers({ environmentId: props.environmentId, input: {} })
      : null,
    m,
  ).data?.servers;
  const open = (listed ?? []).flatMap((server) => {
    const config = servers[server.name];
    return config?.enabled && server.signIn === "signed-out" && server.accounts?.own != null
      ? [{ name: server.name, icon: server.icon, config }]
      : [];
  });
  if (open.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground">
      <T>Sign in to use</T>
      {open.map((server) => (
        <SignInButton key={server.name} environmentId={props.environmentId} {...server} />
      ))}
    </div>
  );
}

function SignInButton(props: {
  readonly environmentId: EnvironmentId;
  readonly name: string;
  readonly icon: string | undefined;
  readonly config: McpServerConfig;
}) {
  const { begin, dialog } = useConnectorSignIn(props.environmentId, props);
  return (
    <>
      <Button type="button" size="xs" variant="outline" onClick={() => void begin()}>
        <McpServerIcon icon={props.icon} />
        {props.name}
      </Button>
      {dialog}
    </>
  );
}
