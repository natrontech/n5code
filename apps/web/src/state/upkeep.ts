import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { UpkeepJob } from "@t3tools/contracts/upkeep";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import type { EnvironmentPresentation } from "./environments";
import { environmentPresentations } from "./presentation";
import { serverEnvironment } from "./server";

// Natron: what a box does by itself (nightly updates, checks), so a failure there reaches people.

/** A reachable box that says what it runs by itself. */
export const hasUpkeep = (
  environment: Pick<EnvironmentPresentation, "connection" | "serverConfig">,
): boolean =>
  environment.connection.phase === "connected" &&
  environment.serverConfig?.environment.capabilities.upkeep === true;

interface UpkeepFailure {
  readonly environmentId: EnvironmentId;
  readonly box: string;
  readonly folder: string | undefined;
  readonly job: UpkeepJob;
}

export const upkeepFailuresAtom = Atom.make((get): readonly UpkeepFailure[] =>
  [...get(environmentPresentations.presentationsAtom)].flatMap(([environmentId, environment]) => {
    if (!hasUpkeep(environment)) return [];
    const snapshot = AsyncResult.getOrElse(
      get(serverEnvironment.upkeep({ environmentId, input: {} })),
      () => null,
    );
    return (snapshot?.jobs ?? [])
      .filter((job) => job.state === "failed" && !job.running)
      .map((job) => ({
        environmentId,
        box: environment.entry.target.label,
        folder: snapshot?.folder,
        job,
      }));
  }),
).pipe(Atom.withLabel("web-n5-upkeep-failures"));
