import type { EnvironmentId, SourceControlProviderDiscoveryItem } from "@t3tools/contracts";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { Link } from "@tanstack/react-router";
import * as Option from "effect/Option";
import { T, useGT, useMessages, Var } from "gt-react";

import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { sourceControlIcon } from "~/sourceControlPresentation";
import { useEnvironmentQuery } from "~/state/query";
import { sourceControlEnvironment } from "~/state/sourceControl";

/** The hosts Natron works with; any other shows once the box is signed in to it. */
const ALWAYS_SHOWN: ReadonlySet<string> = new Set(["gitlab", "github"]);

/**
 * Natron: the GitLab and GitHub accounts a box works as. Everyone's threads share them, so this
 * says which account that is, or that nobody signed in yet.
 */
export function CodeHostAccounts(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const discovery = useEnvironmentQuery(
    sourceControlEnvironment.discovery({ environmentId: props.environmentId, input: {} }),
    useMessages(),
  );
  // A sign-in happens in a terminal on the box, so coming back to the window asks again.
  useLiveRefresh(
    () => {
      if (!discovery.isPending) discovery.refresh();
    },
    { key: `code-hosts:${props.environmentId}`, intervalMs: null },
  );
  const hosts = (discovery.data?.sourceControlProviders ?? [])
    .filter((item) => ALWAYS_SHOWN.has(item.kind) || item.auth.status === "authenticated")
    .toSorted((left, right) => left.label.localeCompare(right.label));
  if (hosts.length === 0) return null;
  return (
    <SettingsSection
      id="code-hosts"
      title={gt`Code and issues`}
      description={
        <T>
          Everyone's threads use these accounts. Pull requests and issues still show who asked for
          the work.
        </T>
      }
    >
      {hosts.map((item) => (
        <CodeHostRow key={item.kind} environmentId={props.environmentId} item={item} />
      ))}
    </SettingsSection>
  );
}

function CodeHostRow(props: {
  readonly environmentId: EnvironmentId;
  readonly item: SourceControlProviderDiscoveryItem;
}) {
  const { item } = props;
  const Icon = sourceControlIcon(sourceControlClients.get(item.kind));
  const signedIn = item.auth.status === "authenticated";
  const account = Option.getOrNull(item.auth.account);
  const host = Option.getOrNull(item.auth.host);
  return (
    <SettingsRow
      title={
        <span className="inline-flex items-center gap-2">
          <Icon aria-hidden className="size-4 shrink-0" />
          {item.label}
        </span>
      }
      description={
        signedIn ? (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />
            {account === null ? (
              <T>Signed in</T>
            ) : (
              <T>
                Signed in as <Var>{account}</Var>
              </T>
            )}
            {host === null ? null : <span>· {host}</span>}
          </span>
        ) : item.executable ? (
          <T>
            Not signed in. Run{" "}
            <code>
              <Var>{item.executable}</Var> auth login
            </code>{" "}
            in a terminal on this box.
          </T>
        ) : (
          <T>Not signed in on this box.</T>
        )
      }
      control={
        <Button
          size="sm"
          variant="outline"
          render={<Link to="/settings/source-control" search={{ machine: props.environmentId }} />}
        >
          {signedIn ? <T>Manage</T> : <T>Set up</T>}
        </Button>
      }
    />
  );
}
