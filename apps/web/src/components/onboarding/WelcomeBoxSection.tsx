import { useAtomValue } from "@effect/atom-react";
import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import { useGT, useMessages } from "gt-react";
import { LaptopIcon, ServerIcon, UsersIcon } from "lucide-react";
import { useState } from "react";

import { AddEnvironmentDialog } from "~/components/settings/AddEnvironmentDialog";
import { OwnMark } from "~/components/team/OwnMark";
import { PersonMark } from "~/components/team/PersonMark";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { connectedBoxes, welcomeAgentState } from "~/onboarding/welcomePage.logic";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { useEnvironments } from "~/state/environments";
import { useOwnLabel } from "~/state/n5";
import { environmentProvidersIgnoringCheckedAtAtom, serverEnvironment } from "~/state/server";
import { RowIcon } from "./WelcomeAgentSetup";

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
  const boxes = connectedBoxes(environments);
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
      <div className="flex min-w-0 gap-3 py-2 max-sm:flex-col sm:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
          {boxes.length === 0 ? (
            <div className="flex gap-3 text-sm text-muted-foreground">
              <RowIcon>
                <ServerIcon aria-hidden className="size-4" />
              </RowIcon>
              {gt`Agents run on a box. Add one over SSH; it knows you by your key.`}
            </div>
          ) : (
            boxes.map((box) => (
              <div key={box.environmentId} className="flex min-w-0 items-center gap-3 text-sm">
                <RowIcon>
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 rounded-full",
                      box.connection.phase === "connected" ? "bg-success" : "bg-muted-foreground",
                    )}
                  />
                </RowIcon>
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate font-medium">{box.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {connectionStatusTitle(box.connection, m)}
                  </span>
                </span>
              </div>
            ))
          )}
          {ownLabel === null ? null : (
            <div className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground">
              <PersonMark label={ownLabel} className="size-5" />
              <span className="min-w-0 truncate">{gt`You appear as ${{ label: ownLabel }}`}</span>
              <OwnMark name={ownLabel} />
            </div>
          )}
          {/* Who sees what, said once, before the first thread. */}
          <ul className="flex flex-col gap-2 text-sm text-pretty text-muted-foreground">
            <li className="flex gap-3">
              <RowIcon>
                <UsersIcon aria-hidden className="size-4" />
              </RowIcon>
              {gt`On a box, everyone sees every thread and can reply. Agents keep working when you close your laptop.`}
            </li>
            {isElectron ? (
              <li className="flex gap-3">
                <RowIcon>
                  <LaptopIcon aria-hidden className="size-4" />
                </RowIcon>
                {gt`On this computer, only you see your threads. Keep customer data here.`}
              </li>
            ) : null}
          </ul>
        </div>
        <div className="shrink-0 max-sm:pl-8">
          <AddEnvironmentDialog
            open={open}
            routeTarget={null}
            error={error}
            savedEnvironments={saved}
            box
            primary={boxes.length === 0}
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
