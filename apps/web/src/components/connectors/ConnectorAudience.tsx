import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { UsersIcon } from "lucide-react";

import { PersonMark } from "~/components/team/PersonMark";
import { Label } from "~/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { useEnvironment } from "~/state/environments";
import { useOwnName } from "~/state/n5";

/** Natron: whose threads get a connector, chosen where it is added or edited. */
export function ConnectorAudienceField(props: {
  /** Whose it is, or would be. */
  readonly person: string;
  readonly isOwn: boolean;
  readonly value: "person" | "everyone";
  readonly onChange: (value: "person" | "everyone") => void;
}) {
  const gt = useGT();
  const { person } = props;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label render={<span />}>
          <T>Who can use it</T>
        </Label>
        <ToggleGroup
          aria-label={gt`Who can use it`}
          value={[props.value]}
          onValueChange={(values) => {
            const choice = values[0];
            if (choice === "person" || choice === "everyone") props.onChange(choice);
          }}
        >
          <ToggleGroupItem value="person">
            {props.isOwn ? gt`Only me` : gt`Only ${{ person }}`}
          </ToggleGroupItem>
          <ToggleGroupItem value="everyone">
            <T>Everyone</T>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p className="text-xs text-muted-foreground">
        {props.value === "everyone" ? (
          <T>
            Every thread and every schedule on this box gets it, and acts as the account you sign in
            with.
          </T>
        ) : props.isOwn ? (
          <T>Only threads you start get it. Other people's threads and schedules don't.</T>
        ) : (
          gt`Only threads ${{ person }} starts get it. Other people's threads and schedules don't.`
        )}
      </p>
    </div>
  );
}

/** Whose threads get a connector, in its row. */
export function ConnectorAudience(props: {
  readonly environmentId: EnvironmentId;
  readonly owner: string | undefined;
}) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const { owner } = props;
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {owner === undefined ? (
        <UsersIcon aria-hidden className="mx-0.5 size-3" />
      ) : (
        <PersonMark label={owner} className="size-4 text-2xs" />
      )}
      {owner === undefined
        ? gt({ context: "who can use a connector" })`Everyone`
        : owner === ownName
          ? gt`Only you`
          : gt`Only ${{ person: owner }}`}
    </span>
  );
}

/** Names this person's own connectors a schedule's threads won't have, before it runs without them. */
export function ScheduleConnectorHint(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const ownName = useOwnName(props.environmentId);
  const environment = useEnvironment(props.environmentId);
  if (ownName === null) return null;
  const names = Object.entries(environment?.serverConfig?.settings.mcpServers ?? {})
    .filter(([, server]) => server.enabled && server.owner === ownName)
    .map(([name]) => name);
  if (names.length === 0) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {gt`Runs don't get your own connectors: ${{ names: names.join(", ") }}. Set one to Everyone to use it here.`}
    </p>
  );
}
