import { expect, it } from "@effect/vitest";
import { EventId, MessageId, ProjectId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ShellThreadStatus } from "@t3tools/contracts/orchestrationV2";
import { ScheduledTaskUpsertInput } from "@t3tools/contracts/scheduledTask";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as TestClock from "effect/testing/TestClock";
import { afterEach, vi } from "vite-plus/test";

import { makeThread } from "../../testkit/PersistenceFixtures.ts";
import {
  makeScheduledTaskServiceLayer,
  makeStubLaunchResult,
} from "../../testkit/ScheduledTaskHarness.ts";
import * as EventSink from "../orchestration-v2/EventSink.ts";
import * as ScheduledTaskService from "./ScheduledTaskService.ts";

afterEach(() => vi.unstubAllEnvs());

const decodeInput = Schema.decodeUnknownEffect(ScheduledTaskUpsertInput);

it.effect("stops a scheduled run after its working time, not counting the wait for an answer", () =>
  Effect.gen(function* () {
    vi.stubEnv("NATRON_SCHEDULE_MAX_MINUTES", "10");
    yield* TestClock.setTime(Date.parse("2026-11-01T08:00:00.000Z"));
    const threadId = ThreadId.make("thread-long");
    const runId = RunId.make("run-long");
    const projectId = ProjectId.make("project-long");
    const status = yield* Ref.make<OrchestrationV2ShellThreadStatus>("running");
    const sentMessage = yield* Ref.make(MessageId.make("message-none"));
    const stops = yield* Ref.make<ReadonlyArray<unknown>>([]);
    const check = yield* Ref.make<Effect.Effect<void>>(Effect.void);
    const layer = makeScheduledTaskServiceLayer({
      // Capture the check so the test drives each one directly.
      scheduler: {
        register: (name, work) =>
          name !== "schedule-time-limit"
            ? Effect.void
            : Effect.context<Effect.Services<typeof work>>().pipe(
                Effect.flatMap((context) =>
                  Ref.set(check, work.pipe(Effect.provideContext(context), Effect.orDie)),
                ),
              ),
      },
      decorateLaunch: (real) => ({
        ...real,
        launch: (launch) =>
          Ref.set(sentMessage, launch.initialMessage?.messageId ?? MessageId.make("none")).pipe(
            Effect.as(makeStubLaunchResult(threadId, launch)),
          ),
        isNonGitProject: () => Effect.succeed(false),
      }),
      decorateThreadManagement: (real) => ({
        ...real,
        // The outcome watch never ends, so the run stays open.
        getThreadEventSequence: () => Effect.never,
        getThreadShell: (id) =>
          Effect.all([real.getThreadShell(id), Ref.get(status)]).pipe(
            Effect.map(([shell, now]) => (shell === null ? null : { ...shell, status: now })),
          ),
        getProjectThreadRecords: () =>
          Ref.get(sentMessage).pipe(
            Effect.map((userMessageId) => ({ runs: [{ id: runId, userMessageId }] }) as never),
          ),
        interruptThread: (stop) =>
          Ref.update(stops, (all) => [...all, stop]).pipe(
            Effect.as({ type: "no_active_run" } as const),
          ),
      }),
    });
    yield* Effect.gen(function* () {
      const eventSink = yield* EventSink.EventSinkV2;
      const now = yield* DateTime.now;
      yield* eventSink.write({
        events: [
          {
            id: EventId.make("seed:thread-long"),
            type: "thread.created",
            threadId,
            occurredAt: now,
            payload: makeThread(threadId, now, { projectId }),
          },
        ],
      });
      const service = yield* ScheduledTaskService.ScheduledTaskService;
      const { task } = yield* service.upsert(
        yield* decodeInput({
          commandId: "time-limit",
          title: "Nightly review",
          prompt: "Review the open pull requests.",
          enabled: true,
          projectId,
          schedule: { type: "interval", everyMs: 86_400_000 },
          workspaceStrategy: { type: "root" },
          modelSelection: { instanceId: "codex", model: "gpt-5.4" },
          runtimeMode: "full-access",
          interactionMode: "default",
        }),
      );
      yield* service.runNow({ id: task.id });
      const pass = (minutes: number, during: OrchestrationV2ShellThreadStatus) =>
        Ref.set(status, during).pipe(
          Effect.andThen(TestClock.adjust(`${minutes} minutes`)),
          Effect.andThen(Effect.flatten(Ref.get(check))),
        );
      yield* pass(9, "running");
      yield* pass(300, "waiting");
      expect(yield* Ref.get(stops)).toEqual([]);

      yield* pass(1, "running");
      expect(yield* Ref.get(stops)).toMatchObject([
        {
          threadId,
          runId,
          followRestart: true,
          reason: "Stopped after 10 minutes of work, the limit for scheduled runs on this machine.",
        },
      ]);
      yield* pass(1, "running");
      expect(yield* Ref.get(stops)).toHaveLength(1);
    }).pipe(Effect.provide(layer));
  }),
);
