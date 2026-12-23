import * as Schema from "effect/Schema";

import { IsoDateTime, PositiveInt, TrimmedNonEmptyString } from "./baseSchemas.ts";

/**
 * Natron: the jobs a machine runs by itself, such as nightly updates. NATRON_UPKEEP names a command
 * on that machine. `list` prints an UpkeepSnapshot as JSON, `log <job>` prints the last run's
 * output, `run <job>` starts a job and returns, `pause` and `resume` hold and release schedules.
 */
export const UpkeepJob = Schema.Struct({
  id: TrimmedNonEmptyString,
  name: TrimmedNonEmptyString,
  /** What it does and when, in a sentence or two. */
  detail: Schema.String,
  /** `waiting`: nothing broke, but a person has to do something. */
  state: Schema.Literals(["ok", "failed", "waiting", "never"]),
  /** How the last run went, in one line. */
  summary: Schema.String,
  lastRunAt: Schema.NullOr(IsoDateTime),
  running: Schema.Boolean,
  canRun: Schema.Boolean,
  hasLog: Schema.Boolean,
  /** What to ask an agent when it failed. */
  fixPrompt: Schema.optionalKey(Schema.String),
});
export type UpkeepJob = typeof UpkeepJob.Type;

/** A schedule this machine should have. It is only offered: a person checks and creates it. */
export const UpkeepSchedule = Schema.Struct({
  name: TrimmedNonEmptyString,
  detail: Schema.String,
  prompt: TrimmedNonEmptyString,
  everyMinutes: PositiveInt,
  gateScript: Schema.optionalKey(TrimmedNonEmptyString),
  /** The checkout it works on. */
  folder: TrimmedNonEmptyString,
});
export type UpkeepSchedule = typeof UpkeepSchedule.Type;

export const UpkeepSnapshot = Schema.Struct({
  jobs: Schema.Array(UpkeepJob),
  /** Set while no schedule may start here. */
  paused: Schema.NullOr(
    Schema.Struct({ by: Schema.NullOr(Schema.String), at: Schema.NullOr(IsoDateTime) }),
  ),
  /** The checkout where an agent fixes these jobs. */
  folder: Schema.optionalKey(Schema.String),
  schedules: Schema.optionalKey(Schema.Array(UpkeepSchedule)),
});
export type UpkeepSnapshot = typeof UpkeepSnapshot.Type;

export const UpkeepLogInput = Schema.Struct({ job: TrimmedNonEmptyString });
export type UpkeepLogInput = typeof UpkeepLogInput.Type;

export const UpkeepLog = Schema.Struct({ text: Schema.String });
export type UpkeepLog = typeof UpkeepLog.Type;

export const UpkeepAction = Schema.Union([
  Schema.Struct({ type: Schema.Literal("run"), job: TrimmedNonEmptyString }),
  Schema.Struct({ type: Schema.Literal("pause") }),
  Schema.Struct({ type: Schema.Literal("resume") }),
]);
export type UpkeepAction = typeof UpkeepAction.Type;

export class UpkeepError extends Schema.TaggedError<UpkeepError>()("UpkeepError", {
  reason: Schema.String,
}) {
  override get message(): string {
    return this.reason;
  }
}
