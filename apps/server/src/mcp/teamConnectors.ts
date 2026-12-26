// Natron: the connectors a team offers on this machine, from `connectors.json` in T3's home folder.
import { TeamConnector } from "@t3tools/contracts/agentTools";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

const decodeTeamConnectors = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Array(TeamConnector)),
);

/** Empty without the file, and when it can't be read: the log then says why. */
export const readTeamConnectors = Effect.fn("teamConnectors.read")(function* (baseDir: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(baseDir, "connectors.json");
  if (!(yield* fs.exists(file).pipe(Effect.orElseSucceed(() => false)))) return [];
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(decodeTeamConnectors),
    Effect.catch((error) =>
      Effect.logWarning(`Couldn't read ${file}: ${error.message}`).pipe(Effect.as([])),
    ),
  );
});
