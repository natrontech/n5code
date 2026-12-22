import {
  AuthProvidersManageScope,
  type EnvironmentId,
  type ServerProvider,
} from "@t3tools/contracts";
import type { LimitPresentations } from "@t3tools/shared/usageLimits";
import { useGT } from "gt-react";

import { ProviderAuthenticationSection } from "~/components/settings/ProviderAuthenticationSection";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { useEnvironmentScope } from "~/state/session";

interface SignIn {
  readonly environmentId: EnvironmentId;
  readonly machine: string;
  readonly provider: ServerProvider;
}

const needsSignIn = (provider: ServerProvider) =>
  provider.usageLimits?.unavailable?.signIn === true;

/** Agents whose limits only need a sign-in, and everything else, which the page shows as before. */
export function splitLimitsSignIns(presentations: LimitPresentations) {
  const signIns: SignIn[] = [];
  const others = new Map(presentations);
  for (const [environmentId, presentation] of presentations) {
    const config = presentation.serverConfig;
    const waiting = config?.providers.filter(needsSignIn) ?? [];
    if (config === null || waiting.length === 0) continue;
    const machine = presentation.entry.target.label;
    signIns.push(...waiting.map((provider) => ({ environmentId, machine, provider })));
    const providers = config.providers.filter((provider) => !needsSignIn(provider));
    others.set(environmentId, { ...presentation, serverConfig: { ...config, providers } });
  }
  return { signIns, others };
}

/**
 * Natron: a box runs Claude on a long-lived token, which cannot read the plan's limits. This
 * sign-in only reads them; the box's threads stay on the token.
 */
export function LimitsSignIn({ environmentId, machine, provider }: SignIn) {
  const gt = useGT();
  const allowed = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex max-w-xl flex-col gap-1">
        <h2 className="text-sm font-medium">{gt`Show the Claude limits of ${{ machine }}`}</h2>
        <p className="text-sm text-muted-foreground">
          {gt`${{ machine }} runs Claude on a long-lived token, which cannot read the plan's limits. Sign in once with the Claude account this machine uses, not your own. Threads keep running on the token.`}
        </p>
      </div>
      <SettingsGroup>
        <ProviderAuthenticationSection
          environmentId={environmentId}
          environmentLabel={machine}
          instanceId={provider.instanceId}
          // The token's own sign-in says nothing about this one.
          provider={{ ...provider, auth: { status: "unauthenticated" } }}
          readOnly={!allowed}
        />
      </SettingsGroup>
    </section>
  );
}
