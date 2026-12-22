import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { readTeamConnectors } from "./teamConnectors.ts";

const read = (content: string | null) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const home = yield* fs.makeTempDirectoryScoped();
    if (content !== null) {
      yield* fs.writeFileString((yield* Path.Path).join(home, "connectors.json"), content);
    }
    return yield* readTeamConnectors(home);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

it.effect("offers what the team's file lists, and nothing without a readable one", () =>
  Effect.gen(function* () {
    const wiki = {
      name: "wiki",
      brand: "Wiki",
      about: "Our pages",
      config: { transport: { type: "http", url: "https://wiki.example/mcp" }, ownAccounts: true },
    };
    const logs = { name: "logs", brand: "Logs", about: "Raw logs", laptopOnly: "Customer data" };
    const [first, second] = yield* read(JSON.stringify([wiki, logs]));
    assert.deepStrictEqual(first?.config, {
      enabled: true,
      ownAccounts: true,
      transport: { type: "http", url: "https://wiki.example/mcp", headers: [] },
    });
    assert.isUndefined(second?.config);
    assert.strictEqual(second?.laptopOnly, "Customer data");
    assert.deepStrictEqual(yield* read(null), []);
    assert.deepStrictEqual(yield* read("{ not json"), []);
  }),
);
