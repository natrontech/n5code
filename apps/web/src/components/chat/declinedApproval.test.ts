import {
  MessageId,
  RunId,
  RuntimeRequestId,
  ThreadId,
  TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import * as DateTime from "effect/DateTime";
import { expect, it } from "vite-plus/test";

import { deriveTimelineEntriesFromVisibleTurnItems } from "../../session-logic";
import { deriveMessagesTimelineRows } from "./MessagesTimeline.logic";

const threadId = ThreadId.make("approval-thread");
const runId = RunId.make("approval-run");
const at = DateTime.makeUnsafe("2026-12-23T00:00:00.000Z");

function rowsAfter(decision: "accept" | "decline") {
  const base = (id: string, ordinal: number) => ({
    id: TurnItemId.make(id),
    threadId,
    runId,
    nodeId: null,
    providerThreadId: null,
    providerTurnId: null,
    nativeItemRef: null,
    parentItemId: null,
    ordinal,
    status: "completed" as const,
    title: null,
    startedAt: at,
    completedAt: at,
    updatedAt: at,
  });
  const items = [
    {
      ...base("prompt", 0),
      type: "user_message" as const,
      messageId: MessageId.make("prompt"),
      text: "Clean up",
      attachments: [],
      inputIntent: "turn_start" as const,
      createdBy: "user" as const,
      creationSource: "web" as const,
    },
    { ...base("command", 1), type: "command_execution" as const, input: "rm notes.txt" },
    {
      ...base("approval", 2),
      type: "approval_request" as const,
      requestId: RuntimeRequestId.make("approval"),
      requestKind: "command" as const,
      prompt: "rm notes.txt",
      response: { decision, by: { sessionId: "session:person-b", label: "Person B" } },
    },
    {
      ...base("answer", 3),
      type: "assistant_message" as const,
      messageId: MessageId.make("answer"),
      text: "Done",
      streaming: false,
    },
  ];
  return deriveMessagesTimelineRows({
    timelineEntries: deriveTimelineEntriesFromVisibleTurnItems({
      visibleTurnItems: items.map((item, position) => ({
        position,
        visibility: "local" as const,
        sourceThreadId: threadId,
        sourceItemId: item.id,
        item,
      })),
      optimisticMessages: [],
    }),
    latestRun: {
      runId,
      status: "completed",
      startedAt: DateTime.formatIso(at),
      completedAt: DateTime.formatIso(at),
    },
    runningRunId: null,
    isWorking: false,
    activeTurnStartedAt: null,
    turnDiffSummaries: [],
    supportsConversationRollback: false,
  }).map((row) => row.kind);
}

it("keeps a declined command visible in a finished run and folds an approved one", () => {
  expect(rowsAfter("decline")).toEqual(["message", "turn-fold", "work", "message"]);
  expect(rowsAfter("accept")).toEqual(["message", "turn-fold", "message"]);
});
