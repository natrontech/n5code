import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import type { UsageStarter } from "@t3tools/contracts/usage";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/sql/SqlClient";

/**
 * Natron: which person or schedule started the thread behind each provider session, by the
 * session's native id. People on a box share one plan, so its usage has to say who used it.
 */
export const SessionStarters = Context.Reference<Effect.Effect<ReadonlyMap<string, UsageStarter>>>(
  "natron/usage/sessionStarters/SessionStarters",
  {
    defaultValue: () => Effect.succeed(new Map()),
  },
);

/**
 * An agent's own threads carry no starter, so they count for whoever started the first one.
 * ponytail: a thread someone took over counts for them from its start; keep each run's person
 * here if that ever has to be exact.
 */
const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  return sql<{
    readonly session_id: string;
    readonly origin_id: string;
    readonly label: string | null;
  }>`
    SELECT
      json_extract(provider_thread.payload_json, '$.nativeThreadRef.nativeId') AS session_id,
      json_extract(starter.payload_json, '$.createdByClient.sessionId') AS origin_id,
      json_extract(starter.payload_json, '$.createdByClient.label') AS label
    FROM orchestration_v2_projection_provider_threads AS provider_thread
    JOIN orchestration_v2_projection_threads AS thread
      ON thread.thread_id = provider_thread.thread_id
    JOIN orchestration_v2_projection_threads AS starter
      ON starter.thread_id = CASE
        WHEN json_extract(thread.payload_json, '$.createdByClient.sessionId') IS NOT NULL
          THEN thread.thread_id
        ELSE json_extract(thread.payload_json, '$.lineage.rootThreadId')
      END
    WHERE json_extract(provider_thread.payload_json, '$.nativeThreadRef.nativeId') IS NOT NULL
      AND json_extract(starter.payload_json, '$.createdByClient.sessionId') IS NOT NULL
  `.pipe(
    Effect.map(
      (rows): ReadonlyMap<string, UsageStarter> =>
        new Map(
          rows.map((row) => [
            row.session_id,
            {
              name: row.label ?? "",
              schedule: scheduledTaskIdOfOrigin({ sessionId: row.origin_id }) !== null,
            },
          ]),
        ),
    ),
    // Usage without names is still usage.
    Effect.catch((cause) =>
      Effect.logWarning("failed to read who started the provider sessions", { cause }).pipe(
        Effect.as(new Map<string, UsageStarter>()),
      ),
    ),
  );
});

export const layer = Layer.effect(SessionStarters, make);
