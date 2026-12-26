import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  type SourceControlProviderDiscoveryItem,
  SourceControlProviderKind,
} from "@t3tools/contracts/sourceControl";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { Link } from "@tanstack/react-router";
import * as Option from "effect/Option";
import { T, useGT, useMessages, Var } from "gt-react";

import { sourceControlHostIcon } from "~/components/CommandPaletteAddProject";
import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import { CodeHostSignInButton, codeHostToSignIn } from "./CodeHostSignIn";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { useEnvironmentQuery } from "~/state/query";
import { sourceControlEnvironment } from "~/state/sourceControl";

/** The hosts Natron works with; any other shows once the box is signed in to it. */
const ALWAYS_SHOWN = ["github", "gitlab"].map((kind) => SourceControlProviderKind.make(kind));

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
  // Someone may have signed in from a terminal, so coming back to the window asks again.
  useLiveRefresh(
    () => {
      if (!discovery.isPending) discovery.refresh();
    },
    { key: `code-hosts:${props.environmentId}`, intervalMs: null },
  );
  // The box asks each host's tool who is signed in, which takes seconds. The rows are there already.
  const hosts =
    discovery.data === null && discovery.error === null
      ? ALWAYS_SHOWN.map((kind) => ({ kind, item: null }))
      : (discovery.data?.sourceControlProviders ?? [])
          .filter(
            (item) => ALWAYS_SHOWN.includes(item.kind) || item.auth.status === "authenticated",
          )
          .map((item) => ({ kind: item.kind, item }))
          .toSorted((left, right) => left.item.label.localeCompare(right.item.label));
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
      {hosts.map(({ kind, item }) =>
        item === null ? (
          <SettingsRow
            key={kind}
            title={<HostName kind={kind} label={sourceControlClients.get(kind).label} />}
            description={<T>Checking…</T>}
          />
        ) : (
          <CodeHostRow
            key={kind}
            environmentId={props.environmentId}
            item={item}
            onSignedIn={discovery.refresh}
          />
        ),
      )}
    </SettingsSection>
  );
}

function HostName(props: { readonly kind: SourceControlProviderKind; readonly label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      {sourceControlHostIcon(sourceControlClients.get(props.kind), "size-4 shrink-0")}
      {props.label}
    </span>
  );
}

function CodeHostRow(props: {
  readonly environmentId: EnvironmentId;
  readonly item: SourceControlProviderDiscoveryItem;
  readonly onSignedIn: () => void;
}) {
  const { item } = props;
  const signedIn = item.auth.status === "authenticated";
  const account = Option.getOrNull(item.auth.account);
  const host = Option.getOrNull(item.auth.host);
  return (
    <SettingsRow
      data-n5-inline
      title={<HostName kind={item.kind} label={item.label} />}
      description={
        signedIn ? (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />
            <span>
              {account === null ? (
                <T>Signed in</T>
              ) : (
                <T>
                  Signed in as <Var>{account}</Var>
                </T>
              )}
              {host === null ? null : `\u00a0· ${host}`}
            </span>
          </span>
        ) : (
          <T>Not signed in on this box.</T>
        )
      }
      control={
        !signedIn && codeHostToSignIn(item.kind) ? (
          <CodeHostSignInButton
            environmentId={props.environmentId}
            kind={item.kind}
            onSignedIn={props.onSignedIn}
            inRow
          />
        ) : (
          <Button
            size="sm"
            variant="outline"
            render={
              <Link to="/settings/source-control" search={{ machine: props.environmentId }} />
            }
          >
            {signedIn ? <T>Manage</T> : <T>Set up</T>}
          </Button>
        )
      }
    />
  );
}
