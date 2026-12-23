import { useAtomValue } from "@effect/atom-react";
import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { useGT, useMessages } from "gt-react";
import { LaptopIcon, UsersIcon } from "lucide-react";
import { useState } from "react";

import { AddEnvironmentDialog } from "~/components/settings/AddEnvironmentDialog";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { welcomeAgentState } from "~/onboarding/welcomePage.logic";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { useEnvironments } from "~/state/environments";
import { useOwnLabel } from "~/state/n5";
import { environmentProvidersIgnoringCheckedAtAtom, serverEnvironment } from "~/state/server";

const agentReadyAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const settings = get(serverEnvironment.configValueAtom(environmentId))?.settings;
    return (get(environmentProvidersIgnoringCheckedAtAtom(environmentId)) ?? []).some(
      (provider) => welcomeAgentState(provider, settings) === "ready",
    );
  }).pipe(Atom.withLabel(`web-welcome-agent-ready:${environmentId}`)),
);
const agentReadyListAtom = environmentAtomList("web-welcome-agent-ready-list", agentReadyAtom);

/** Natron: a connected box whose agents can start right away, by its name. */
export function useReadyBox(): string | null {
  const { environments } = useEnvironments();
  const boxes = environments.filter(
    ({ entry, connection }) =>
      entry.target._tag !== "PrimaryConnectionTarget" && connection.phase === "connected",
  );
  const ready = useAtomValue(
    agentReadyListAtom(environmentIdsKey(boxes.map((box) => box.environmentId))),
  );
  return boxes.find((_box, index) => ready[index])?.label ?? null;
}

/**
 * Natron: the first step on a laptop is a box. Over SSH the box names this client after the
 * key it came in with, so "you" needs no form. A browser is already on a box: the one serving it.
 */
export function WelcomeBoxSection() {
  const gt = useGT();
  const m = useMessages();
  const { environments } = useEnvironments();
  const ownLabel = useOwnLabel();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = environments.filter(
    (environment) => environment.entry.target._tag !== "PrimaryConnectionTarget",
  );
  const boxes = isElectron ? saved : environments;
  return (
    <section className="grid gap-x-10 border-b border-border/60 py-4 sm:grid-cols-[6rem_minmax(0,1fr)]">
      <h2 className="text-sm leading-10 text-muted-foreground">{gt`Box`}</h2>
      <div className="flex min-w-0 flex-col gap-2 py-2">
        {boxes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {gt`Agents run on a box. Add one over SSH; it knows you by your key.`}
          </p>
        ) : (
          boxes.map((box) => (
            <div key={box.environmentId} className="flex min-w-0 items-center gap-2 text-sm">
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  box.connection.phase === "connected" ? "bg-success" : "bg-muted-foreground",
                )}
              />
              <span className="min-w-0 truncate font-medium">{box.label}</span>
              <span className="truncate text-xs text-muted-foreground">
                {connectionStatusTitle(box.connection, m)}
              </span>
            </div>
          ))
        )}
        {ownLabel === null ? null : (
          <p className="text-sm text-muted-foreground">{gt`You appear as ${{ label: ownLabel }}`}</p>
        )}
        {/* Who sees what, said once, before the first thread. */}
        <ul className="flex flex-col gap-1.5 py-1 text-sm text-muted-foreground [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">
          <li className="flex gap-2">
            <UsersIcon aria-hidden />
            {gt`On a box, everyone sees every thread and can reply. Agents keep working when you close your laptop.`}
          </li>
          {isElectron ? (
            <li className="flex gap-2">
              <LaptopIcon aria-hidden />
              {gt`On this computer, only you see your threads. Keep customer data here.`}
            </li>
          ) : null}
        </ul>
        <div>
          <AddEnvironmentDialog
            open={open}
            routeTarget={null}
            error={error}
            savedEnvironments={saved}
            box
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) setError(null);
            }}
            onErrorChange={setError}
          />
        </div>
      </div>
    </section>
  );
}
