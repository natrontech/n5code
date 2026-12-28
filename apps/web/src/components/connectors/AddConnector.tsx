import type { McpServerConfig, TeamConnector } from "@t3tools/contracts/agentTools";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT, useMessages } from "gt-react";
import { LaptopIcon } from "lucide-react";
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
import { useEnvironment } from "~/state/environments";
import { useOwnName } from "~/state/n5";
import { formatEnvironmentQueryError } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import {
  audienceConfig,
  audienceOf,
  ConnectorAudienceField,
  type ConnectorAudienceValue,
} from "./ConnectorAudience";
import { KNOWN_CONNECTORS } from "./knownConnectors";
import { useConnectorSignIn } from "./useConnectorSignIn";

/** Something to connect here: one of the team's own tools, or a well-known service. */
interface OfferedConnector {
  readonly name: string;
  readonly brand: string;
  readonly about: string;
  readonly transport: McpServerConfig["transport"];
  readonly audience: ConnectorAudienceValue;
}

const urlOf = ({ transport }: Pick<McpServerConfig, "transport">) =>
  transport.type === "http" ? transport.url : null;

/** Natron: what a box can connect in one go: choose who uses it, approve, done. */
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
  const [chosen, setChosen] = useState<OfferedConnector | null>(null);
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

  const added = new Set(Object.values(configs).map(urlOf));
  const isNew = (name: string, url: string | null) =>
    !Object.hasOwn(configs, name) && (url === null || !added.has(url));
  const team = useEnvironment(environmentId)?.serverConfig?.teamConnectors ?? [];
  const offered = team.flatMap(({ config, ...tool }): OfferedConnector[] =>
    config !== undefined && isNew(tool.name, urlOf(config))
      ? [{ ...tool, transport: config.transport, audience: audienceOf(config) }]
      : [],
  );
  const elsewhere = team.filter(({ config }) => config === undefined);
  const known = KNOWN_CONNECTORS.flatMap(({ about, url, ...service }): OfferedConnector[] =>
    isNew(service.name, url) && !team.some(({ name }) => name === service.name)
      ? [
          {
            ...service,
            about: m(about),
            transport: { type: "http", url, headers: [] },
            audience: "own-accounts",
          },
        ]
      : [],
  );
  const choose = (connector: OfferedConnector) => {
    setChosen(connector);
    setPicked(connector.audience);
    setFailure(null);
    setChoosing(true);
  };

  const connect = async (connector: OfferedConnector) => {
    setSaving(true);
    setFailure(null);
    const config: McpServerConfig = {
      enabled: true,
      transport: connector.transport,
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
    // A server the box starts itself has nobody to sign in.
    if (connector.transport.type === "http") void begin();
  };

  return (
    <>
      {offered.length === 0 ? null : (
        <SettingsSection
          id="connector-team"
          title={gt`Your team's tools`}
          description={<T>What your team works with, ready to connect on this box.</T>}
        >
          <ConnectorOffers connectors={offered} onChoose={choose} />
        </SettingsSection>
      )}
      {known.length === 0 ? null : (
        <SettingsSection
          id="connector-catalog"
          title={team.length === 0 ? gt`Add a connector` : gt`More services`}
          description={<T>You approve it in your browser. Nobody copies a key.</T>}
        >
          <ConnectorOffers connectors={known} onChoose={choose} />
        </SettingsSection>
      )}
      {elsewhere.length === 0 ? null : (
        <SettingsSection
          id="connector-elsewhere"
          title={gt`Not on this box`}
          description={
            <T>
              Everyone shares a box, so some tools stay with the agent on your own laptop, which
              only you use.
            </T>
          }
        >
          <ul className="@container/elsewhere divide-y divide-border/60">
            {elsewhere.map((tool) => (
              <TeamToolElsewhere key={tool.name} tool={tool} />
            ))}
          </ul>
        </SettingsSection>
      )}
      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogPopup className="max-w-lg">
          {chosen === null ? null : (
            <>
              <DialogHeader>
                <DialogTitle>{gt`Connect ${{ connector: chosen.brand }}`}</DialogTitle>
                <DialogDescription>
                  {chosen.transport.type === "http"
                    ? gt`Agents get tools for ${{ connector: chosen.brand }}. You sign in there next.`
                    : gt`Agents get tools for ${{ connector: chosen.brand }}. Nobody signs in to it.`}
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
                    signsIn={chosen.transport.type === "http"}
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
                  {chosen.transport.type === "http" ? <T>Continue to sign-in</T> : <T>Connect</T>}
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

function ConnectorOffers(props: {
  readonly connectors: ReadonlyArray<OfferedConnector>;
  readonly onChoose: (connector: OfferedConnector) => void;
}) {
  const gt = useGT();
  return (
    <div className="@container/catalog">
      <ul className="grid py-1 @min-[36rem]/catalog:grid-cols-2">
        {props.connectors.map((connector) => (
          <li key={connector.name} className="flex min-w-0 items-center gap-3 px-4 py-2.5">
            <ConnectorMark connector={connector} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{connector.brand}</p>
              <p className="text-xs text-muted-foreground @min-[36rem]/catalog:line-clamp-2">
                {connector.about}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              aria-label={gt`Connect ${{ connector: connector.brand }}`}
              onClick={() => props.onChoose(connector)}
            >
              <T>Connect</T>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A tool of the team that can't be connected here, and why. */
function TeamToolElsewhere({ tool }: { readonly tool: TeamConnector }) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
      <ConnectorMark connector={tool} />
      {/* In a narrow list the note goes below, so the name and the reason keep the width. */}
      <div className="min-w-48 flex-1">
        <p className="truncate text-sm font-medium">{tool.brand}</p>
        <p className="text-xs text-muted-foreground">
          {[tool.about, tool.laptopOnly ?? tool.waitsFor].filter((part) => part).join(". ")}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground @max-md/elsewhere:w-full @max-md/elsewhere:ps-12">
        {tool.laptopOnly === undefined ? (
          <T>Not ready yet</T>
        ) : (
          <>
            <LaptopIcon aria-hidden className="size-3.5" />
            <T>Only on your laptop</T>
          </>
        )}
      </span>
    </li>
  );
}

function ConnectorMark({
  connector,
}: {
  readonly connector: { readonly name: string; readonly brand: string };
}) {
  const icon = KNOWN_CONNECTORS.find(({ name }) => name === connector.name)?.icon;
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background text-sm font-semibold"
    >
      {icon === undefined ? (
        connector.brand.charAt(0)
      ) : (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-4.5">
          <path d={icon} />
        </svg>
      )}
    </span>
  );
}
