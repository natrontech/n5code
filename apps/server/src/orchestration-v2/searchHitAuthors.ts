import type { MessageId } from "@t3tools/contracts/baseSchemas";
import { OrchestrationV2ClientOrigin } from "@t3tools/contracts/orchestrationV2";
import type { OrchestrationThreadSearchMatch } from "@t3tools/contracts/threadSearch";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import type * as SqlError from "effect/sql/SqlError";

const decodeOrigin = Schema.decodeUnknownOption(Schema.fromJsonString(OrchestrationV2ClientOrigin));

/**
 * Natron: adds who sent each hit's message. Read for the final hits only, so a search still
 * parses no message it does not return.
 */
export const withHitAuthors = (
  sql: SqlClient.SqlClient,
  hits: ReadonlyArray<OrchestrationThreadSearchMatch & { readonly messageId: MessageId }>,
): Effect.Effect<ReadonlyArray<OrchestrationThreadSearchMatch>, SqlError.SqlError> =>
  hits.length === 0
    ? Effect.succeed(hits)
    : sql<{ readonly id: string; readonly origin: string | null }>`
        SELECT message_id AS id, json_extract(payload_json, '$.createdByClient') AS origin
        FROM orchestration_v2_projection_messages
        WHERE message_id IN ${sql.in(hits.map((hit) => hit.messageId))}
      `.pipe(
        Effect.map((rows) => {
          const origins = new Map(rows.map((row) => [row.id, decodeOrigin(row.origin)]));
          return hits.map((hit) => {
            const author = Option.getOrNull(origins.get(hit.messageId) ?? Option.none());
            return author === null ? hit : { ...hit, author };
          });
        }),
      );
