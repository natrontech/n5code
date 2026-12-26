import {
  type UpkeepAction,
  UpkeepError,
  type UpkeepLog,
  type UpkeepLogInput,
  UpkeepSnapshot,
} from "@t3tools/contracts/upkeep";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import * as ProcessRunner from "../processRunner.ts";

/** Natron: shows and starts the jobs this machine runs by itself (NATRON_UPKEEP). */
export class Upkeep extends Context.Service<
  Upkeep,
  {
    readonly read: Effect.Effect<UpkeepSnapshot, UpkeepError>;
    readonly log: (input: UpkeepLogInput) => Effect.Effect<UpkeepLog, UpkeepError>;
    /** `by` names the person who asked, for the note on a pause. */
    readonly act: (
      action: UpkeepAction,
      by: string | undefined,
    ) => Effect.Effect<UpkeepSnapshot, UpkeepError>;
  }
>()("t3/upkeep/Upkeep") {}

const decodeSnapshot = Schema.decodeUnknownEffect(Schema.fromJsonString(UpkeepSnapshot));

const make = Effect.gen(function* () {
  const runner = yield* ProcessRunner.ProcessRunner;

  const call = Effect.fn("Upkeep.call")(function* (args: ReadonlyArray<string>, by?: string) {
    const environment = yield* HostProcess.Environment;
    const command = environment.NATRON_UPKEEP?.trim();
    if (!command) return yield* new UpkeepError({ reason: "This machine lists no upkeep jobs." });
    const result = yield* runner
      .run({
        command,
        args,
        ...(by === undefined ? {} : { env: { ...environment, NATRON_PERSON: by } }),
        timeout: "20 seconds",
        maxOutputBytes: 512 * 1024,
        outputMode: "truncate",
      })
      .pipe(Effect.mapError((error) => new UpkeepError({ reason: error.message })));
    if (result.code !== 0) {
      const note = result.stderr.trim().split("\n", 1)[0]?.slice(0, 300);
      return yield* new UpkeepError({ reason: note || "The upkeep command failed." });
    }
    return result.stdout;
  });

  const read = call(["list"]).pipe(
    Effect.flatMap((json) =>
      decodeSnapshot(json).pipe(
        Effect.tapError((cause) => Effect.logWarning("Upkeep list is not readable", { cause })),
        Effect.mapError(
          () => new UpkeepError({ reason: "Could not read this machine's upkeep jobs." }),
        ),
      ),
    ),
  );

  const log = Effect.fn("Upkeep.log")(function* ({ job }: UpkeepLogInput) {
    return { text: yield* call(["log", job]) };
  });

  const act = Effect.fn("Upkeep.act")(function* (action: UpkeepAction, by: string | undefined) {
    yield* call(action.type === "run" ? ["run", action.job] : [action.type], by);
    return yield* read;
  });

  return Upkeep.of({ read, log, act });
});

export const layer = Layer.effect(Upkeep, make);
