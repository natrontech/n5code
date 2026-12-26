import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { Link } from "@tanstack/react-router";
import { useOpenLink } from "~/browser/useOpenLink";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { T, useGT } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";

import { sourceControlHostIcon } from "../CommandPaletteAddProject";
import { CodeHostSignInButton, codeHostToSignIn } from "../connectors/CodeHostSignIn";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { PullRequestGlyph } from "./pullRequestIcons";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { useEnvironments } from "~/state/environments";

export function PullRequestsUnavailableState({
  icon,
  title,
  error,
  onRetry,
  refreshing = false,
  host,
  settingsEnvironmentId,
  signIn,
}: {
  icon?: ReactNode;
  title?: string;
  error: string;
  onRetry?: () => void;
  refreshing?: boolean;
  settingsEnvironmentId?: EnvironmentId;
  /** Natron: the host this environment has no account on yet. */
  signIn?: string | undefined;
  host?: {
    readonly url: string;
    readonly openLabel: string;
    readonly threadRef: ScopedThreadRef | null;
  };
}) {
  const gt = useGT();
  const openLink = useOpenLink(host?.threadRef);
  const { environments } = useEnvironments();
  const signInHost = codeHostToSignIn(signIn);
  const machine = environments.find((it) => it.environmentId === settingsEnvironmentId)?.label;
  return (
    <Empty className="scrollbar-gutter-both min-h-0 justify-center-safe overflow-y-auto [&>*]:shrink-0">
      <EmptyMedia variant="icon">
        {signInHost
          ? sourceControlHostIcon(sourceControlClients.get(signInHost), "size-4.5")
          : (icon ?? <PullRequestGlyph.pullRequest />)}
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>
          {signInHost && machine
            ? gt`${{ machine }} has no ${{ host: sourceControlClients.get(signInHost).label }} account yet`
            : (title ?? gt`Could not load pull requests`)}
        </EmptyTitle>
        <EmptyDescription>
          {signInHost ? gt`Sign in once to see its pull requests and issues here.` : error}
        </EmptyDescription>
      </EmptyHeader>
      {onRetry || host || settingsEnvironmentId ? (
        <div className="flex flex-wrap justify-center gap-2">
          {settingsEnvironmentId && signInHost ? (
            <CodeHostSignInButton
              environmentId={settingsEnvironmentId}
              kind={signInHost}
              {...(onRetry ? { onSignedIn: onRetry } : {})}
            />
          ) : settingsEnvironmentId ? (
            <Button
              size="sm"
              variant="outline"
              render={<Link to="/connectors" search={{ machine: settingsEnvironmentId }} />}
            >
              {gt`Open connectors`}
            </Button>
          ) : null}
          {onRetry ? (
            <Button
              size="sm"
              variant="outline"
              onClick={onRetry}
              disabled={refreshing}
              aria-busy={refreshing}
            >
              <RefreshIcon size="sm" refreshing={refreshing} />
              <T>Retry</T>
            </Button>
          ) : null}
          {host ? (
            <Button
              size="sm"
              variant="outline"
              render={<a href={host.url} target="_blank" rel="noopener noreferrer" />}
              onClick={(event) => {
                event.preventDefault();
                void openLink(host.url, { event }).catch(console.error);
              }}
            >
              <ExternalLinkIcon aria-hidden className="size-3.5" />
              {host.openLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Empty>
  );
}
