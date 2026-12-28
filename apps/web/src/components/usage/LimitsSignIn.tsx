import { AuthProvidersManageScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerProvider } from "@t3tools/contracts/server";
import { UsageProviderKind } from "@t3tools/contracts/usage";
import { makeWindow } from "@t3tools/shared/usageFormat";
import type { LimitAccount, LimitPresentations } from "@t3tools/shared/usageLimits";
import * as Arr from "effect/Array";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { ProviderAuthenticationSection } from "~/components/settings/ProviderAuthenticationSection";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { useIsShared } from "~/state/n5";
import { useEnvironmentScope } from "~/state/session";
import { useUsage } from "~/state/usage";
import { UsageStarters, useStarterRows } from "./UsageStarters";
import { PROVIDER_PRESENTATION } from "./usageProviders";
import { tellsStartersApart } from "./starterRows";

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

/** Natron: a box's plan and a laptop's own are not one allowance, so each machine keeps its own. */
export const limitsByMachine = (accounts: readonly LimitAccount[]) =>
  Object.values(
    Arr.groupBy(accounts, ({ environments }) =>
      environments.map(({ environmentId }) => environmentId).join(),
    ),
  );

export function SharedLimitsNote(props: {
  readonly environmentId: EnvironmentId;
  readonly driver: ServerProvider["driver"];
}) {
  return useIsShared(props.environmentId) ? (
    <>
      <p className="text-xs text-muted-foreground">
        <T>Everyone on this box shares these limits.</T>
      </p>
      <LimitsStarters {...props} />
    </>
  ) : null;
}

/** Who used up a box's plan: only this machine and this agent count towards these limits. */
function LimitsStarters(props: {
  readonly environmentId: EnvironmentId;
  readonly driver: ServerProvider["driver"];
}) {
  const [lastWeek] = useState(() => makeWindow(7, undefined, "day"));
  const others = UsageProviderKind.literals.filter(
    (provider) => PROVIDER_PRESENTATION[provider].driverKind !== props.driver,
  );
  const { merged } = useUsage(lastWeek, new Set([props.environmentId]), new Set(others));
  const rows = useStarterRows(merged, "cost");
  return tellsStartersApart(rows) ? <UsageStarters rows={rows} metric="cost" sharesOnly /> : null;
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
          {gt`${{ machine }} runs Claude on a long-lived token, which cannot read the plan's limits. Sign in once with the Claude account this machine uses, not your own.`}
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
