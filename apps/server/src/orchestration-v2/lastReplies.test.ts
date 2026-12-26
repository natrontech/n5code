import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import { readLastReplies } from "./lastReplies.ts";

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const at = (minute: number) => `2026-12-01T00:0${minute}:00.000Z`;

const seedThread = (id: string, runs: ReadonlyArray<ReadonlyArray<string>>, status = "completed") =>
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
        status,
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

const seedItem = (runId: string, ordinal: number, type: string, message: string, id = type) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`INSERT INTO orchestration_v2_projection_turn_items ${sql.insert({
      turn_item_id: `turn-item:run:${runId}:signal:${id}`,
      thread_id: runId.replace(/-run-\d+$/, ""),
      run_id: runId,
      ordinal,
      type,
      status: "completed",
      updated_at: at(ordinal),
      payload_json: encodeJson({ message }),
    })}`;
  });

it.effect("reads why the latest run was stopped", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* seedThread("person", [["I start."]], "interrupted");
    yield* seedItem("person-run-0", 1, "run_interrupt_request", "Stopped by Person B");
    yield* seedItem("person-run-0", 2, "run_interrupt_result", "Stopped by the provider");
    yield* seedThread("restart", [["I start."]], "cancelled");
    yield* seedItem(
      "restart-run-0",
      1,
      "system_notice",
      "The server restarted.",
      "server-recovery",
    );
    yield* seedThread("unknown", [["I start."]], "interrupted");
    yield* seedItem("unknown-run-0", 1, "system_notice", "A tool is missing.");
    const reasons = yield* readLastReplies(
      sql,
      ["person", "restart", "unknown"].map((id) => ThreadId.make(id)),
    );
    assert.deepStrictEqual(reasons, {
      [ThreadId.make("person")]: "Stopped by Person B",
      [ThreadId.make("restart")]: "The server restarted.",
    });
  }).pipe(Effect.provide(SqlitePersistence.layerMemory)),
);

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
