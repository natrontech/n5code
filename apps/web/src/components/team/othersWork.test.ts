import { AuthSessionId, EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { mSource } from "gt-react";
import { expect, it } from "vite-plus/test";

import type { MessageResolver } from "../../i18n/messages";
import { everyoneLosesLines, otherOwners, stoppedAgentsLines } from "./othersWork";

const environmentId = EnvironmentId.make("box");
const by = (sessionId: string, label: string) => ({
  environmentId,
  createdByClient: { sessionId, label },
});
const own = (shared: boolean) => () => ({
  sessionId: AuthSessionId.make("s1"),
  name: "Person A",
  shared,
});

it("names the colleagues whose work a delete removes, each once", () => {
  const work = [
    by("s1", "Person A"),
    by("s9", "Person A"),
    by("s3", "Person C"),
    by("s2", "Person B"),
    {
      environmentId,
      createdByClient: scheduleClientOrigin("t", "Nightly", by("s2", "Person B").createdByClient),
    },
    by("s4", "Chrome on macOS"),
    { environmentId },
  ];
  expect(otherOwners(work, own(true))).toEqual(["Person B", "Person C"]);
  expect(otherOwners(work, own(false))).toEqual([]);
});

it("says that everyone loses it on a shared box only", () => {
  const m = (() => "Everyone") as MessageResolver;
  expect(everyoneLosesLines(environmentId, m, own(true))).toEqual(["Everyone"]);
  expect(everyoneLosesLines(environmentId, m, own(false))).toEqual([]);
});

it("names whose agents a provider edit stops, only while they work and only if it restarts", () => {
  const instanceId = ProviderInstanceId.make("claude");
  const thread = (
    sessionId: string,
    label: string,
    status: "running" | "idle",
    on = instanceId,
  ) => ({
    ...by(sessionId, label),
    runtime: {
      status,
      activeRunId: null,
      providerInstanceId: on,
      providerName: null,
      lastError: null,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  });
  const threads = [
    thread("s1", "Person A", "running"),
    thread("s2", "Person B", "running"),
    thread("s3", "Person C", "idle"),
    thread("s4", "Person D", "running", ProviderInstanceId.make("codex")),
  ];
  const previous = { driver: ProviderDriverKind.make("claudeAgent"), displayName: "Claude" };
  const m = ((message) => mSource(message)) as MessageResolver;
  const lines = (next: object) =>
    stoppedAgentsLines(
      threads,
      { environmentId, instanceId },
      { previous, next: { ...previous, ...next } },
      m,
      own(true),
    );
  expect(lines({ config: { binaryPath: "/opt/claude" } })).toEqual([
    "This stops the agents of Person B.",
  ]);
  expect(lines({ displayName: "Claude 2", accentColor: "#fff" })).toEqual([]);
  expect(lines({ config: { customModels: ["claude-next"] } })).toEqual([]);
});
