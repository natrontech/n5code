import type { McpServerConfig } from "@t3tools/contracts/agentTools";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT } from "gt-react";
import { UsersIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PersonMark } from "~/components/team/PersonMark";
import { Label } from "~/components/ui/label";
import { Radio, RadioGroup } from "~/components/ui/radio-group";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useEnvironment } from "~/state/environments";
import { useIsShared, useOwnName } from "~/state/n5";

/** Natron: whose threads get a connector, and whose account they act as. */
export type ConnectorAudienceValue = "person" | "own-accounts" | "everyone";

export const audienceOf = (
  config: Pick<McpServerConfig, "owner" | "ownAccounts">,
): ConnectorAudienceValue =>
  config.owner !== undefined ? "person" : config.ownAccounts === true ? "own-accounts" : "everyone";

/** What a config saves for the choice; `person` is whose it is, or would be. */
export const audienceConfig = (
  value: ConnectorAudienceValue,
  person: string | null,
): Pick<McpServerConfig, "owner" | "ownAccounts"> =>
  value === "person" && person !== null
    ? { owner: person }
    : value === "own-accounts"
      ? { ownAccounts: true }
      : {};

/** The choice, where a connector is added or edited. */
export function ConnectorAudienceField(props: {
  readonly person: string;
  readonly isOwn: boolean;
  /** People sign in to it, so each can use their own account. */
  readonly signsIn: boolean;
  readonly value: ConnectorAudienceValue;
  readonly onChange: (value: ConnectorAudienceValue) => void;
}) {
  const gt = useGT();
  const { person } = props;
  return (
    <div className="grid gap-3">
      <Label render={<span />}>
        <T>Who can use it</T>
      </Label>
      <RadioGroup
        aria-label={gt`Who can use it`}
        value={props.value}
        onValueChange={(value) => props.onChange(value as ConnectorAudienceValue)}
      >
        {props.signsIn ? (
          <AudienceChoice
            value="own-accounts"
            label={<T>Everyone, each with their own account</T>}
            detail={<T>A thread acts as the person who started it. Schedules don't get it.</T>}
          />
        ) : null}
        <AudienceChoice
          value="person"
          label={props.isOwn ? gt`Only me` : gt`Only ${{ person }}`}
          detail={
            props.isOwn ? (
              <T>Only threads you start get it. Other people's threads and schedules don't.</T>
            ) : (
              gt`Only threads ${{ person }} starts get it. Other people's threads and schedules don't.`
            )
          }
        />
        <AudienceChoice
          value="everyone"
          label={props.signsIn ? <T>Everyone, with one shared account</T> : <T>Everyone</T>}
          detail={
            props.signsIn ? (
              <T>Every thread and schedule on this box acts as the account you sign in with.</T>
            ) : (
              <T>Every thread and schedule on this box gets it.</T>
            )
          }
        />
      </RadioGroup>
    </div>
  );
}

function AudienceChoice(props: {
  readonly value: ConnectorAudienceValue;
  readonly label: ReactNode;
  readonly detail: ReactNode;
}) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <span className="flex h-5 items-center">
        <Radio value={props.value} />
      </span>
      <span className="grid gap-0.5">
        <span>{props.label}</span>
        <span className="text-xs text-muted-foreground">{props.detail}</span>
      </span>
    </label>
  );
}

const SHOWN_PEOPLE = 3;

/** Whose threads get a connector, in its row. */
export function ConnectorAudience(props: {
  readonly environmentId: EnvironmentId;
  readonly config: McpServerConfig;
  /** Who signed in, where each person has their own account. */
  readonly signedIn: ReadonlyArray<string> | undefined;
}) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const { owner } = props.config;
  const people = props.signedIn ?? [];
  if (audienceOf(props.config) === "own-accounts") {
    return (
      <SharedTooltipTrigger
        render={
          <span
            tabIndex={0}
            className="flex shrink-0 cursor-default items-center gap-1.5 rounded-xs text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        }
        label={
          people.length === 0
            ? gt`Each person signs in with their own account. Nobody has yet.`
            : gt`Each person signs in with their own account. Signed in: ${{ names: people.join(", ") }}.`
        }
      >
        {people.length === 0 ? (
          <UsersIcon aria-hidden className="mx-0.5 size-3" />
        ) : (
          <span aria-hidden className="flex -space-x-1">
            {people.slice(0, SHOWN_PEOPLE).map((person) => (
              <PersonMark key={person} label={person} small className="ring-1 ring-background" />
            ))}
          </span>
        )}
        <T>Own accounts</T>
        {people.length > SHOWN_PEOPLE ? ` +${people.length - SHOWN_PEOPLE}` : null}
      </SharedTooltipTrigger>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {owner === undefined ? (
        <UsersIcon aria-hidden className="mx-0.5 size-3" />
      ) : (
        <PersonMark label={owner} small />
      )}
      {owner === undefined
        ? gt({ context: "who can use a connector" })`Everyone`
        : owner === ownName
          ? gt`Only you`
          : gt`Only ${{ person: owner }}`}
    </span>
  );
}

/** Who else loses a connector, in the question about removing it. */
export function ConnectorLostBy(props: {
  readonly environmentId: EnvironmentId;
  readonly name: string;
}) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const shared = useIsShared(props.environmentId);
  const servers = useEnvironment(props.environmentId)?.serverConfig?.settings.mcpServers;
  const config = servers?.[props.name];
  if (config === undefined || shared !== true || (ownName !== null && config.owner === ownName))
    return null;
  return (
    <span className="block">
      {config.owner === undefined
        ? gt`Everyone on this box loses it.`
        : gt`It belongs to ${{ name: config.owner }}, who loses it too.`}
    </span>
  );
}

/** Names the connectors a schedule's threads won't have, before it runs without them. */
export function ScheduleConnectorHint(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const environment = useEnvironment(props.environmentId);
  const names = Object.entries(environment?.serverConfig?.settings?.mcpServers ?? {})
    .filter(
      ([, server]) =>
        server.enabled &&
        (server.ownAccounts === true || (ownName !== null && server.owner === ownName)),
    )
    .map(([name]) => name);
  if (names.length === 0) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {gt`Runs don't get these connectors: ${{ names: names.join(", ") }}. A schedule only uses connectors everyone shares, with one account.`}
    </p>
  );
}
