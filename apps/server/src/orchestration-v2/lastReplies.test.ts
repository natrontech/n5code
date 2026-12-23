import { ThreadId } from "@t3tools/contracts";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import { readLastReplies } from "./lastReplies.ts";

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const at = (minute: number) => `2026-12-01T00:0${minute}:00.000Z`;

const seedThread = (id: string, runs: ReadonlyArray<ReadonlyArray<string>>) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`INSERT INTO orchestration_v2_projection_threads ${sql.insert({
      thread_id: id,
      project_id: "project",
      title: id,
      default_provider: "claudeAgent",
      provider_instance_id: "claudeAgent",
      runtime_mode: "auto",
      interaction_mode: "default",
      created_at: at(0),
      updated_at: at(0),
      payload_json: "{}",
    })}`;
    for (const [ordinal, replies] of runs.entries()) {
      const runId = `${id}-run-${ordinal}`;
      yield* sql`INSERT INTO orchestration_v2_projection_runs ${sql.insert({
        run_id: runId,
        thread_id: id,
        ordinal,
        provider: "claudeAgent",
        provider_instance_id: "claudeAgent",
        status: "completed",
        requested_at: at(ordinal),
        payload_json: "{}",
      })}`;
      for (const [index, text] of replies.entries()) {
        yield* sql`INSERT INTO orchestration_v2_projection_messages ${sql.insert({
          message_id: `${runId}-${index}`,
          thread_id: id,
          run_id: runId,
          role: "assistant",
          streaming: 0,
          created_at: at(ordinal + index),
          updated_at: at(ordinal + index),
          payload_json: encodeJson({ text }),
        })}`;
      }
    }
  });

it.effect("reads how the latest run ended, and nothing for a silent one", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* seedThread("answered", [["old"], ["I start.", "All tests pass.", " "]]);
    yield* seedThread("silent", [["old"], []]);
    const replies = yield* readLastReplies(
      sql,
      ["answered", "silent", "unknown"].map((id) => ThreadId.make(id)),
    );
    assert.deepStrictEqual(replies, { [ThreadId.make("answered")]: "All tests pass." });
  }).pipe(Effect.provide(SqlitePersistence.layerMemory)),
);
