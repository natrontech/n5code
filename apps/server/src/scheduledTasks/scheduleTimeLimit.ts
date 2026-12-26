import { CommandId, type MessageId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import { scheduleTimeLimitReason } from "@t3tools/shared/scheduleOrigin";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";

interface OpenRun {
  readonly threadId: ThreadId;
  readonly messageId: MessageId;
}

/**
 * Natron: stops a schedule's run once it has worked for NATRON_SCHEDULE_MAX_MINUTES, so an agent
 * that goes in circles at night leaves the shared plan to the others. No variable, no limit. Time
 * spent waiting for a person's answer doesn't count.
 */
export const makeScheduleTimeLimit = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const threadManagement = yield* ThreadManagementService.ThreadManagementService;
  const minutes = Number((yield* HostProcess.Environment).NATRON_SCHEDULE_MAX_MINUTES);
  const reason = scheduleTimeLimitReason(minutes);
  const stopped = new Set<MessageId>();
  const workedMs = new Map<MessageId, number>();
  let checkedAtMs = yield* Clock.currentTimeMillis;

  const checkRun = Effect.fnUntraced(function* (
    { threadId, messageId }: OpenRun,
    nowMs: number,
    sinceLastCheckMs: number,
  ) {
    const shell = yield* threadManagement.getThreadShell(threadId);
    if (shell === null || shell.status !== "running") return;
    const request = shell.pendingRuntimeRequest;
    if (request !== null && request.blocking !== false) return;
    const worked = (workedMs.get(messageId) ?? 0) + sinceLastCheckMs;
    workedMs.set(messageId, worked);
    if (worked < minutes * 60_000 || stopped.has(messageId)) return;
    const thread = { projectId: shell.projectId, threadId };
    const { runs } = yield* threadManagement.getProjectThreadRecords(thread, ["runs"]);
    // A prompt that joined a turn someone else started never ends that turn.
    const run = runs.find((candidate) => candidate.userMessageId === messageId);
    if (run === undefined) return;
    stopped.add(messageId);
    yield* threadManagement
      .interruptThread({
        ...thread,
        runId: run.id,
        // After a server restart another run continues this one.
        followRestart: true,
        commandId: CommandId.make(`schedule-time-limit:${messageId}:${nowMs}`),
        reason,
      })
      .pipe(Effect.tapError(() => Effect.sync(() => stopped.delete(messageId))));
  });

  const stopLongRuns = Effect.gen(function* () {
    if (!(minutes > 0)) return;
    const open = yield* sql<OpenRun>`
      SELECT pending_outcome_thread_id AS "threadId", pending_outcome_message_id AS "messageId"
      FROM scheduled_tasks WHERE pending_outcome_message_id IS NOT NULL
    `.pipe(NodeSqliteClient.readOnly);
    const nowMs = yield* Clock.currentTimeMillis;
    // ponytail: a machine that sleeps counts its sleep as work, and a restart starts from zero.
    const sinceLastCheckMs = nowMs - checkedAtMs;
    checkedAtMs = nowMs;
    yield* Effect.forEach(
      open,
      (run) =>
        checkRun(run, nowMs, sinceLastCheckMs).pipe(
          Effect.catch((cause) =>
            Effect.logWarning("Could not check a scheduled run's time limit", {
              threadId: run.threadId,
              cause,
            }),
          ),
        ),
      { discard: true },
    );
  });

  return {
    stopLongRuns,
    /** Why this run was stopped, for the schedule's own error line. */
    stopReason: (messageId: MessageId) => (stopped.has(messageId) ? reason : undefined),
  };
});
