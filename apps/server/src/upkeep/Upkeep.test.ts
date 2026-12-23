import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as ProcessRunner from "../processRunner.ts";
import * as Upkeep from "./Upkeep.ts";

const layer = Upkeep.layer.pipe(
  Layer.provide(ProcessRunner.layer),
  Layer.provideMerge(NodeServices.layer),
);

/** A box whose upkeep command is this shell script. */
const withCommand = <A, E, R>(script: string, effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const command = path.join(yield* fs.makeTempDirectoryScoped(), "upkeep.sh");
    yield* fs.writeFileString(command, `#!/bin/sh\ncd "$(dirname "$0")" || exit 1\n${script}`);
    yield* fs.chmod(command, 0o755);
    return yield* effect.pipe(
      Effect.provideService(HostProcess.Environment, {
        ...(yield* HostProcess.Environment),
        NATRON_UPKEEP: command,
      }),
    );
  });

const JOBS = `[{"id":"updates","name":"Updates","detail":"","state":"ok","summary":"All went well",
"lastRunAt":null,"running":false,"canRun":true,"hasLog":true}]`;

it.layer(layer)("Upkeep", (it) => {
  it.effect("pauses with the person's name, and lists what the box says", () =>
    withCommand(
      `case $1 in
  pause) printf %s "$NATRON_PERSON" > by ;;
  list) printf '{"jobs":%s,"paused":{"by":"%s","at":null}}' '${JOBS}' "$(cat by)" ;;
esac`,
      Effect.gen(function* () {
        const snapshot = yield* (yield* Upkeep.Upkeep).act({ type: "pause" }, "Person B");
        expect(snapshot.paused?.by).toBe("Person B");
        expect(snapshot.jobs.map((job) => job.name)).toEqual(["Updates"]);
      }),
    ),
  );

  it.effect("hands on the schedules a box should have", () =>
    withCommand(
      `printf '{"jobs":[],"paused":null,"schedules":[{"name":"Loop","detail":"","prompt":"Work","everyMinutes":240,"folder":"/code"}]}'`,
      Effect.gen(function* () {
        const { schedules } = yield* (yield* Upkeep.Upkeep).read;
        expect(schedules?.map(({ name, everyMinutes }) => [name, everyMinutes])).toEqual([
          ["Loop", 240],
        ]);
      }),
    ),
  );

  it.effect("passes a job's name as one argument, never to a shell", () =>
    withCommand(
      `printf '%s|%s' "$#" "$2"`,
      Effect.gen(function* () {
        const { text } = yield* (yield* Upkeep.Upkeep).log({ job: "a; echo b" });
        expect(text).toBe("2|a; echo b");
      }),
    ),
  );

  it.effect("says why the command failed, and refuses an answer it cannot read", () =>
    Effect.gen(function* () {
      const upkeep = yield* Upkeep.Upkeep;
      const refused = yield* withCommand("echo 'no such job' >&2; exit 1", upkeep.read).pipe(
        Effect.flip,
      );
      expect(refused.message).toBe("no such job");
      const unreadable = yield* withCommand("echo '{}'", upkeep.read).pipe(Effect.flip);
      expect(unreadable.message).toBe("Could not read this machine's upkeep jobs.");
    }),
  );
});
