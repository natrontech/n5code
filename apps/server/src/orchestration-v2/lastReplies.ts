import type { ThreadId } from "@t3tools/contracts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";
import type * as SqlError from "effect/sql/SqlError";

/**
 * Natron: how each thread's latest run ended, in the agent's words. Only the start, which is
 * enough for one line in a list. A run without a reply has none, so no older one shows instead.
 */
export const readLastReplies = (
  sql: SqlClient.SqlClient,
  threadIds: ReadonlyArray<ThreadId>,
): Effect.Effect<Record<ThreadId, string>, SqlError.SqlError> =>
  threadIds.length === 0
    ? Effect.succeed({})
    : sql<{ readonly thread_id: ThreadId; readonly text: string | null }>`
        SELECT t.thread_id, (
          SELECT substr(json_extract(m.payload_json, '$.text'), 1, 400)
          FROM orchestration_v2_projection_messages AS m
          WHERE m.run_id = (
              SELECT r.run_id FROM orchestration_v2_projection_runs AS r
              WHERE r.thread_id = t.thread_id
              ORDER BY r.ordinal DESC LIMIT 1
            )
            AND m.role = 'assistant' AND m.streaming = 0
            AND trim(json_extract(m.payload_json, '$.text')) <> ''
          ORDER BY m.created_at DESC, m.message_id DESC LIMIT 1
        ) AS text
        FROM orchestration_v2_projection_threads AS t
        WHERE t.deleted_at IS NULL AND t.thread_id IN ${sql.in(threadIds)}
      `.pipe(
        NodeSqliteClient.readOnly,
        Effect.map((rows): Record<ThreadId, string> =>
          Object.fromEntries(rows.flatMap((row) => (row.text ? [[row.thread_id, row.text]] : []))),
        ),
      );
