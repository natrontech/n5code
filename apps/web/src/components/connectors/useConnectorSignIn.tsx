import type { McpServerConfig } from "@t3tools/contracts/agentTools";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { useGT, useMessages } from "gt-react";

import { useMcpSignInDialog, useMcpSignInReturn } from "~/components/chat/McpSignInDialog";
import { formatEnvironmentQueryError } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

/** Natron: signs a box in to one of its connectors, and says whose account that will be. */
export function useConnectorSignIn(
  environmentId: EnvironmentId,
  connector: {
    readonly name: string;
    readonly projectId?: ProjectId | undefined;
    readonly config: Pick<McpServerConfig, "owner" | "ownAccounts"> | undefined;
  } | null,
) {
  const gt = useGT();
  const m = useMessages();
  const start = useAtomCommand(serverEnvironment.mcpGatewaySignInStart, { reportFailure: false });
  const complete = useAtomCommand(serverEnvironment.mcpGatewaySignInComplete, {
    reportFailure: false,
  });
  const returnTo = useMcpSignInReturn(environmentId);
  const input = connector && {
    server: connector.name,
    ...(connector.projectId === undefined ? {} : { projectId: connector.projectId }),
  };
  const config = connector?.config;
  return useMcpSignInDialog(
    input && {
      server: input.server,
      note:
        connector?.projectId !== undefined
          ? undefined
          : config?.ownAccounts === true
            ? gt`Use your own account. Only threads you start act as it.`
            : config?.owner !== undefined
              ? gt`Only threads you start act as this account.`
              : gt`Everyone's threads and schedules act as this account.`,
      start: async () => {
        const result = await start({ environmentId, input: { ...input, ...returnTo } });
        return result._tag === "Failure"
          ? { ok: false, message: formatEnvironmentQueryError(result.cause, m) }
          : { ok: true, value: result.value };
      },
      complete: async (callbackUrl) => {
        const result = await complete({
          environmentId,
          input: callbackUrl === undefined ? input : { ...input, callbackUrl },
        });
        return result._tag === "Failure"
          ? { ok: false, message: formatEnvironmentQueryError(result.cause, m) }
          : { ok: true, value: result.value };
      },
    },
  );
}
