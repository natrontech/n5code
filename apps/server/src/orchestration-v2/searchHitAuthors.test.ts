import { MessageId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import { withHitAuthors } from "./searchHitAuthors.ts";

const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

const hit = (id: string) => ({
  threadId: ThreadId.make("thread"),
  projectId: ProjectId.make("project"),
  messageId: MessageId.make(id),
  source: "user" as const,
  snippet: id,
  messageCreatedAt: null,
});

it.effect("names who sent a message, and leaves one without a sender as it is", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const personB = { sessionId: "session-b", label: "Person B" };
    for (const [id, payload] of [
      ["sent", { text: "sent", createdByClient: personB }],
      ["older", { text: "older" }],
    ] as const) {
      yield* sql`INSERT INTO orchestration_v2_projection_messages ${sql.insert({
        message_id: id,
        thread_id: "thread",
        run_id: null,
        role: "user",
        streaming: 0,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
        payload_json: encodeJson(payload),
      })}`;
    }
    assert.deepStrictEqual(yield* withHitAuthors(sql, [hit("older"), hit("sent")]), [
      hit("older"),
      { ...hit("sent"), author: personB },
    ]);
    assert.deepStrictEqual(yield* withHitAuthors(sql, []), []);
  }).pipe(Effect.provide(SqlitePersistence.layerMemory)),
);
