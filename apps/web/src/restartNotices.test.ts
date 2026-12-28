import { RunId, RuntimeRequestId, ThreadId, TurnItemId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { withoutAnsweredRestarts } from "./restartNotices";

const now = DateTime.makeUnsafe("2026-12-23T12:00:00.000Z");
const threadId = ThreadId.make("thread-1");

function row(
  item: Record<string, unknown> & { readonly id: string; readonly run: string },
): OrchestrationV2ProjectedTurnItem {
  const { id, run, ...rest } = item;
  return {
    position: 0,
    visibility: "local",
    sourceThreadId: threadId,
    sourceItemId: TurnItemId.make(id),
    item: {
      id: TurnItemId.make(id),
      threadId,
      runId: RunId.make(run),
      nodeId: null,
      providerThreadId: null,
      providerTurnId: null,
      nativeItemRef: null,
      parentItemId: null,
      ordinal: 0,
      status: "completed",
      title: null,
      startedAt: now,
      completedAt: now,
      updatedAt: now,
      ...rest,
    },
  } as unknown as OrchestrationV2ProjectedTurnItem;
}

const notice = (run: string) =>
  row({
    id: `turn-item:run:${encodeURIComponent(run)}:signal:server-recovery`,
    run,
    type: "system_notice",
    message: "The server restarted",
  });
const resumed = (cutOff: string, run: string) =>
  row({
    id: `turn-item:message:${encodeURIComponent(`message:restart-continuation:${cutOff}`)}`,
    run,
    type: "notification",
    source: { kind: "system" },
    outcome: "updated",
    summary: "Restarted and resumed",
  });
const question = (run: string, status: string) =>
  row({
    id: "turn-item:question",
    run,
    type: "user_input_request",
    requestId: RuntimeRequestId.make("request-1"),
    questions: [],
    status,
  });
const answer = (run: string) =>
  row({
    id: "turn-item:answer",
    run,
    type: "user_message",
    messageId: "async-answer:request-1",
    text: "Blue",
  });

const first = "run:thread:thread-1:ordinal:1";
const second = "run:thread:thread-1:ordinal:2";

describe("restart notices", () => {
  it("leaves out the notice of a run that was resumed, and only that one", () => {
    const line = resumed(first, second);
    const last = notice(second);
    expect(withoutAnsweredRestarts([notice(first), line, last])).toEqual([line, last]);
  });

  it("keeps the notice when nothing went on, and the same rows", () => {
    const rows = [notice(first)];
    expect(withoutAnsweredRestarts(rows)).toBe(rows);
  });

  it("leaves out the notice while the agent's question is open or answered later", () => {
    const open = question(first, "waiting");
    expect(withoutAnsweredRestarts([open, notice(first)])).toEqual([open]);

    const answered = question(first, "completed");
    const later = answer(second);
    expect(withoutAnsweredRestarts([answered, notice(first), later])).toEqual([answered, later]);
  });

  it("keeps the notice after a question that was answered before the restart or dismissed", () => {
    for (const status of ["completed", "cancelled"]) {
      const rows = [question(first, status), notice(first)];
      expect(withoutAnsweredRestarts(rows)).toBe(rows);
    }
    const rows = [question(first, "completed"), answer(first), notice(first)];
    expect(withoutAnsweredRestarts(rows)).toBe(rows);
  });
});
