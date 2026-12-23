import { scheduleClientOrigin } from "@t3tools/shared/scheduleOrigin";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../test-fixtures";
import { asOwnerLeftIt, inboxState, newestScheduleRuns, personsTurn } from "./inbox";
import { lookRequestForMe } from "./n5";

const now = "2026-06-20T12:00:00.000Z";
const later = "2026-06-20T18:00:00.000Z";
const earlier = "2026-06-20T06:00:00.000Z";

const base = makeThreadFixture();
const asking = { ...base, hasPendingUserInput: true };
const done = {
  ...base,
  lastVisitedAt: earlier,
  latestRun: { status: "completed", completedAt: "2026-06-20T11:00:00.000Z" },
} as typeof base;

describe("inboxState", () => {
  it("lists a question, and a result nobody has opened", () => {
    expect(inboxState(asking, now)).toBe("waiting");
    expect(inboxState(done, now)).toBe("finished");
    expect(inboxState({ ...done, lastVisitedAt: now }, now)).toBeNull();
    expect(inboxState(base, now)).toBeNull();
  });

  it("lists a stopped run only when a schedule started it", () => {
    const latestRun = { ...done.latestRun, status: "interrupted" } as typeof base.latestRun;
    const createdByClient = scheduleClientOrigin("nightly", "Nightly");
    expect(inboxState({ ...done, latestRun }, now)).toBeNull();
    expect(inboxState({ ...done, latestRun, createdByClient }, now)).toBe("finished");
    expect(inboxState({ ...done, latestRun, createdByClient, lastVisitedAt: now }, now)).toBeNull();
  });

  it("keeps a result its owner hasn't seen when someone else settled or snoozed it", () => {
    const createdByClient = { sessionId: "b", label: "Person B", putAwayBy: "Person C" };
    const settled = { ...done, createdByClient, settledAt: now };
    expect(inboxState(settled, now)).toBeNull();
    expect(inboxState(asOwnerLeftIt(settled), now)).toBe("finished");
    expect(inboxState(asOwnerLeftIt({ ...settled, lastVisitedAt: now }), now)).toBeNull();
    const own = { ...settled, createdByClient: { sessionId: "b", label: "Person B" } };
    expect(inboxState(asOwnerLeftIt(own), now)).toBeNull();
  });

  it("leaves out settled threads, and snoozed ones until they are back", () => {
    expect(inboxState({ ...asking, settledAt: earlier }, now)).toBeNull();
    const snoozed = { ...done, snoozedAt: "2026-06-20T11:30:00.000Z" };
    expect(inboxState({ ...snoozed, snoozedUntil: later }, now)).toBeNull();
    expect(inboxState({ ...snoozed, snoozedUntil: "2026-06-20T11:45:00.000Z" }, now)).toBe(
      "finished",
    );
  });
});

it("asks only the colleague who was named to look at a thread", () => {
  const lookRequest = { to: "Person B", by: "Person C" };
  expect(lookRequestForMe({ lookRequest }, { name: "Person B" })).toBe(lookRequest);
  expect(lookRequestForMe({ lookRequest }, { name: "Person C" })).toBeNull();
  expect(lookRequestForMe({ lookRequest }, { name: null })).toBeNull();
  expect(lookRequestForMe({ lookRequest: null }, { name: "Person B" })).toBeNull();
  expect(lookRequestForMe({}, { name: null })).toBeNull();
});

it("keeps only the last finished run of each schedule", () => {
  const run = (task: string, completedAt: string | null) =>
    ({
      ...base,
      createdByClient: scheduleClientOrigin(task, "Nightly"),
      latestRun: { status: completedAt === null ? "running" : "completed", completedAt },
    }) as typeof base;
  const old = run("nightly", earlier);
  const last = run("nightly", now);
  const other = run("weekly", earlier);
  const runs = newestScheduleRuns([last, old, run("nightly", null), other, done]);
  expect([...runs]).toEqual([last, other]);
});

it("lists a pull request once the agent is done with it", () => {
  type Link = Parameters<typeof personsTurn>[0];
  const turn = (snapshot: Partial<Link["snapshot"]>, source: Link["source"] = "created") =>
    personsTurn({
      source,
      snapshot: { state: "open", isDraft: false, checksState: "passing", ...snapshot },
    } as Link);
  expect(turn({})).toBe("merge");
  expect(turn({ reviewDecision: "review-required" })).toBe("review");
  expect(turn({ checksState: null })).toBe("unchecked");
  const agents: Partial<Link["snapshot"]>[] = [
    { isDraft: true },
    { state: "merged" },
    { checksState: "pending" },
    { checksState: "failing" },
    { mergeability: "conflicting" },
    { reviewDecision: "changes-requested" },
  ];
  expect(agents.map((snapshot) => turn(snapshot))).toEqual(agents.map(() => null));
  expect(turn({}, "agent")).toBeNull();
});
