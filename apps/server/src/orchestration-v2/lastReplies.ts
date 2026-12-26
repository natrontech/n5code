import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";
import type * as SqlError from "effect/sql/SqlError";

/**
 * Natron: how each thread's latest run ended: the agent's last words, or why it was stopped.
 * Only the start, which is enough for one line in a list. A run without either has none, so no
 * older one shows instead.
 */
export const readLastReplies = (
  sql: SqlClient.SqlClient,
  threadIds: ReadonlyArray<ThreadId>,
): Effect.Effect<Record<ThreadId, string>, SqlError.SqlError> =>
  threadIds.length === 0
    ? Effect.succeed({})
    : sql<{ readonly thread_id: ThreadId; readonly text: string | null }>`
        SELECT t.thread_id, CASE WHEN r.status IN ('interrupted', 'cancelled') THEN (
          SELECT substr(json_extract(i.payload_json, '$.message'), 1, 400)
          FROM orchestration_v2_projection_turn_items AS i
          WHERE i.run_id = r.run_id AND (
            i.type IN ('run_interrupt_request', 'run_interrupt_result')
            OR (i.type = 'system_notice' AND i.turn_item_id LIKE '%:signal:server-recovery')
          )
          -- The request names who stopped it, the result often only that it stopped.
          ORDER BY i.type = 'run_interrupt_request' DESC, i.ordinal DESC LIMIT 1
        ) ELSE (
          SELECT substr(json_extract(m.payload_json, '$.text'), 1, 400)
          FROM orchestration_v2_projection_messages AS m
          WHERE m.run_id = r.run_id
            AND m.role = 'assistant' AND m.streaming = 0
            AND trim(json_extract(m.payload_json, '$.text')) <> ''
          ORDER BY m.created_at DESC, m.message_id DESC LIMIT 1
        ) END AS text
        FROM orchestration_v2_projection_threads AS t
        JOIN orchestration_v2_projection_runs AS r ON r.run_id = (
          SELECT latest.run_id FROM orchestration_v2_projection_runs AS latest
          WHERE latest.thread_id = t.thread_id
          ORDER BY latest.ordinal DESC LIMIT 1
        )
        WHERE t.deleted_at IS NULL AND t.thread_id IN ${sql.in(threadIds)}
      `.pipe(
        NodeSqliteClient.readOnly,
        Effect.map((rows): Record<ThreadId, string> =>
          Object.fromEntries(rows.flatMap((row) => (row.text ? [[row.thread_id, row.text]] : []))),
        ),
      );
