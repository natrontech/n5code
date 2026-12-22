import type { EnvironmentId, McpServerConfig } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { SettingsSection } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { useOwnName } from "~/state/n5";
import { formatEnvironmentQueryError } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import {
  audienceConfig,
  ConnectorAudienceField,
  type ConnectorAudienceValue,
} from "./ConnectorAudience";
import { KNOWN_CONNECTORS, type KnownConnector } from "./knownConnectors";
import { useConnectorSignIn } from "./useConnectorSignIn";

/** Natron: well-known services to connect in one go: choose who uses it, approve, done. */
export function AddConnector(props: {
  readonly environmentId: EnvironmentId;
  readonly configs: Readonly<Record<string, McpServerConfig>>;
}) {
  const { environmentId, configs } = props;
  const gt = useGT();
  const m = useMessages();
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const ownName = useOwnName(environmentId);
  // Kept after its dialog closes: the sign-in that follows is this connector's.
  const [chosen, setChosen] = useState<KnownConnector | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<ConnectorAudienceValue>("own-accounts");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Without a name nobody can tell whose account it is, so there is one for all.
  const access = audienceConfig(ownName === null ? "everyone" : picked, ownName);
  const { begin, dialog } = useConnectorSignIn(
    environmentId,
    chosen && { name: chosen.name, config: access },
  );

  const added = new Set(
    Object.values(configs).flatMap(({ transport }) =>
      transport.type === "http" ? [transport.url] : [],
    ),
  );
  const offered = KNOWN_CONNECTORS.filter(
    ({ name, url }) => !added.has(url) && !Object.hasOwn(configs, name),
  );

  const connect = async (connector: KnownConnector) => {
    setSaving(true);
    setFailure(null);
    const config: McpServerConfig = {
      enabled: true,
      transport: { type: "http", url: connector.url, headers: [] },
      ...access,
    };
    const result = await save({
      environmentId,
      input: { patch: { mcpServers: { [connector.name]: config } } },
    });
    setSaving(false);
    if (result._tag === "Failure") {
      setFailure(formatEnvironmentQueryError(result.cause, m));
      return;
    }
    setChoosing(false);
    void begin();
  };

  return (
    <>
      {offered.length === 0 ? null : (
        <SettingsSection
          id="connector-catalog"
          title={gt`Add a connector`}
          description={<T>You approve it in your browser. Nobody copies a key.</T>}
        >
          <div className="@container/catalog">
            <ul className="grid py-1 @min-[36rem]/catalog:grid-cols-2">
              {offered.map((connector) => (
                <li key={connector.name} className="flex min-w-0 items-center gap-3 px-4 py-2.5">
                  <ConnectorMark connector={connector} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{connector.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{m(connector.about)}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={gt`Connect ${{ connector: connector.label }}`}
                    onClick={() => {
                      setChosen(connector);
                      setPicked("own-accounts");
                      setFailure(null);
                      setChoosing(true);
                    }}
                  >
                    <T>Connect</T>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </SettingsSection>
      )}
      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogPopup className="max-w-lg">
          {chosen === null ? null : (
            <>
              <DialogHeader>
                <DialogTitle>{gt`Connect ${{ connector: chosen.label }}`}</DialogTitle>
                <DialogDescription>
                  {gt`Agents get tools for ${{ connector: chosen.label }}. You sign in there next.`}
                </DialogDescription>
              </DialogHeader>
              <DialogPanel>
                {ownName === null ? (
                  <p className="text-sm text-muted-foreground">
                    <T>
                      Every thread and schedule on this box acts as the account you sign in with.
                    </T>
                  </p>
                ) : (
                  <ConnectorAudienceField
                    person={ownName}
                    isOwn
                    signsIn
                    value={picked}
                    onChange={setPicked}
                  />
                )}
                {failure === null ? null : (
                  <p role="alert" className="mt-3 text-sm text-destructive-foreground">
                    {failure}
                  </p>
                )}
              </DialogPanel>
              <DialogFooter variant="bare">
                <Button variant="outline" onClick={() => setChoosing(false)}>
                  <T>Cancel</T>
                </Button>
                <Button disabled={saving} aria-busy={saving} onClick={() => void connect(chosen)}>
                  <T>Continue to sign-in</T>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogPopup>
      </Dialog>
      {dialog}
    </>
  );
}

function ConnectorMark({ connector }: { readonly connector: KnownConnector }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background text-sm font-semibold"
    >
      {connector.icon === undefined ? (
        connector.label.charAt(0)
      ) : (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-4.5">
          <path d={connector.icon} />
        </svg>
      )}
    </span>
  );
}
