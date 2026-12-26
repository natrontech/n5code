import { useAtomValue } from "@effect/atom-react";
import {
  connectionStatusTitle,
  type EnvironmentConnectionPhase,
} from "@t3tools/client-runtime/connection";
import type { HostPressure } from "@t3tools/contracts/resourceTelemetry";
import type { useGT, useMessages } from "gt-react";

import { type EnvironmentPresentation, useEnvironments } from "~/state/environments";
import { environmentHostPressureAtom } from "~/state/presentation";

const UNREACHABLE: ReadonlySet<EnvironmentConnectionPhase> = new Set([
  "offline",
  "reconnecting",
  "error",
  "unsupported",
]);

// Elevated is a busy machine, which its card shows. Only a severe one is worth a badge.
const stalled = (pressure: HostPressure | undefined) =>
  pressure !== undefined &&
  [pressure.memory, pressure.cpu, pressure.io, pressure.disk].includes("severe");

interface BoxTrouble {
  readonly environment: EnvironmentPresentation;
  /** Set when the box answers but work stalls on it. */
  readonly pressure: HostPressure | undefined;
}

/** Natron: boxes this client cannot reach, and boxes where work stalls. */
export function useBoxTrouble(): BoxTrouble[] {
  const { environments } = useEnvironments();
  const pressures = useAtomValue(environmentHostPressureAtom);
  return environments.flatMap((environment) => {
    const pressure = pressures.get(environment.environmentId);
    if (UNREACHABLE.has(environment.connection.phase)) {
      return [{ environment, pressure: undefined }];
    }
    return stalled(pressure) ? [{ environment, pressure }] : [];
  });
}

export function pressureCauses(gt: ReturnType<typeof useGT>, pressure: HostPressure | undefined) {
  if (pressure === undefined) return [];
  return [
    pressure.memory === "severe" ? gt`Memory` : null,
    pressure.cpu === "severe" ? gt`CPU` : null,
    pressure.io === "severe" || pressure.disk === "severe" ? gt`Disk` : null,
  ].filter((cause): cause is string => cause !== null);
}

/** What is wrong with a box, in one line. */
export const boxTroubleText = (
  gt: ReturnType<typeof useGT>,
  m: ReturnType<typeof useMessages>,
  { environment, pressure }: BoxTrouble,
) =>
  pressure === undefined
    ? connectionStatusTitle(environment.connection, m)
    : gt`Work stalls on this box: ${{ causes: pressureCauses(gt, pressure).join(", ") }}`;
