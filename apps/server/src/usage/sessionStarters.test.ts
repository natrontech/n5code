import { assert, it } from "@effect/vitest";
import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as SessionStarters from "./sessionStarters.ts";

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const at = "2026-12-01T00:00:00.000Z";

const seed = (input: {
  readonly id: string;
  readonly root?: string;
  readonly createdByClient?: { readonly sessionId: string; readonly label: string };
}) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const instance = { provider_instance_id: "claudeAgent", updated_at: at };
    yield* sql`INSERT INTO orchestration_v2_projection_threads ${sql.insert({
      ...instance,
      thread_id: input.id,
      project_id: "project",
      title: input.id,
      default_provider: "claudeAgent",
      runtime_mode: "auto",
      interaction_mode: "default",
      created_at: at,
      payload_json: encodeJson({
        createdByClient: input.createdByClient,
        lineage: { rootThreadId: input.root ?? input.id },
      }),
    })}`;
    yield* sql`INSERT INTO orchestration_v2_projection_provider_threads ${sql.insert({
      ...instance,
      provider_thread_id: `provider-${input.id}`,
      thread_id: input.id,
      provider: "claudeAgent",
      driver: "claudeAgent",
      status: "idle",
      payload_json: encodeJson({ nativeThreadRef: { nativeId: `session-${input.id}` } }),
    })}`;
  });

it.effect("names the person or schedule behind a session, also for an agent's own threads", () =>
  Effect.gen(function* () {
    yield* seed({ id: "asked", createdByClient: { sessionId: "device", label: "Person B" } });
    yield* seed({ id: "by-agent", root: "asked" });
    yield* seed({ id: "nightly", createdByClient: scheduleClientOrigin("task", "Nightly") });
    yield* seed({ id: "unknown" });

    const readStarters = yield* SessionStarters.SessionStarters;
    const starters = yield* readStarters;
    assert.deepEqual(Object.fromEntries(starters), {
      "session-asked": { name: "Person B", schedule: false },
      "session-by-agent": { name: "Person B", schedule: false },
      "session-nightly": { name: "Nightly", schedule: true },
    });
  }).pipe(
    Effect.provide(SessionStarters.layer.pipe(Layer.provideMerge(SqlitePersistence.layerMemory))),
  ),
);
