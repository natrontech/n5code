import { describe, expect, it } from "vite-plus/test";

import {
  concernsPerson,
  isOwnOrigin,
  isPersonName,
  marksRead,
  personBehind,
  putAway,
  SCHEDULE_STOPPED,
  scheduleClientOrigin,
  scheduleTimeLimitReason,
  wasScheduleStopped,
} from "./scheduleOrigin.ts";

it("tells a stopped run from a failed one", () => {
  expect(scheduleTimeLimitReason(1)).toContain("1 minute of");
  expect([scheduleTimeLimitReason(120), SCHEDULE_STOPPED].map(wasScheduleStopped)).toEqual([
    true,
    true,
  ]);
  expect(["The run failed.", null].map(wasScheduleStopped)).toEqual([false, false]);
});

describe("isOwnOrigin", () => {
  const own = { sessionId: "laptop", name: "jan" };

  it("matches this session and other devices with the same ssh name", () => {
    expect(isOwnOrigin({ sessionId: "laptop", label: "Chrome on macOS" }, own)).toBe(true);
    expect(isOwnOrigin({ sessionId: "phone", label: "jan" }, own)).toBe(true);
  });

  it("leaves out other people, schedules and unnamed clients", () => {
    expect(isOwnOrigin({ sessionId: "other", label: "Person B" }, own)).toBe(false);
    expect(isOwnOrigin(scheduleClientOrigin("task", "jan"), own)).toBe(false);
    expect(isOwnOrigin({ sessionId: "other", label: "" }, { sessionId: null, name: null })).toBe(
      false,
    );
    expect(isOwnOrigin(undefined, own)).toBe(false);
  });

  it("takes everything but schedules for theirs on a machine they are alone on", () => {
    const alone = { sessionId: "today", name: null, alone: true };
    expect(isOwnOrigin({ sessionId: "yesterday", label: "N5 Code Desktop" }, alone)).toBe(true);
    expect(isOwnOrigin(scheduleClientOrigin("task", "nightly"), alone)).toBe(false);
  });
});

it("names whoever pressed Run now before whoever made the schedule", () => {
  const maker = { sessionId: "laptop", label: "jan" };
  const starter = { sessionId: "other", label: "Person B" };
  expect(personBehind(scheduleClientOrigin("task", "Nightly check", maker))).toEqual(maker);
  expect(personBehind(scheduleClientOrigin("task", "Nightly check", maker, starter))).toEqual(
    starter,
  );
  expect(personBehind(scheduleClientOrigin("task", "Nightly check"))).toBe(undefined);
});

describe("concernsPerson", () => {
  const own = { sessionId: "laptop", name: "jan", shared: true };
  const other = { sessionId: "other", label: "Person B" };
  const schedule = scheduleClientOrigin("task", "Nightly check");

  it("keeps other people's threads and finished schedules quiet on a shared box", () => {
    expect(concernsPerson({ sessionId: "phone", label: "jan" }, own, true)).toBe(true);
    expect(concernsPerson(other, own, false)).toBe(false);
    expect(concernsPerson(schedule, own, true)).toBe(false);
    expect(concernsPerson(schedule, own, false)).toBe(true);
  });

  it("asks everyone when a device without a name left a question", () => {
    const device = { sessionId: "gone", label: "Chrome on macOS" };
    expect(concernsPerson(device, own, false)).toBe(true);
    expect(concernsPerson(device, own, true)).toBe(false);
  });

  it("tells whoever made a schedule that a run finished", () => {
    const madeBy = (label: string) =>
      scheduleClientOrigin("task", "Nightly check", { sessionId: "gone", label });
    expect(concernsPerson(madeBy("jan"), own, true)).toBe(true);
    expect(concernsPerson(madeBy("Person B"), own, true)).toBe(false);
    expect(concernsPerson(madeBy("Person B"), own, false)).toBe(true);
  });

  it("tells everything on a machine of one's own, and while it is unclear who this is", () => {
    expect(concernsPerson(other, { ...own, shared: false }, true)).toBe(true);
    expect(concernsPerson(schedule, { ...own, shared: false }, true)).toBe(true);
    expect(concernsPerson(other, { ...own, sessionId: null }, true)).toBe(true);
    expect(concernsPerson(undefined, own, true)).toBe(true);
  });
});

describe("isPersonName", () => {
  // Counting devices as people made a laptop say it was shared, and listed its owner twice.
  it.each([
    "N5 Code Desktop",
    "T3 Code client",
    "Chrome on macOS",
    "Safari",
    "Linux",
    "",
    undefined,
  ])("takes %s for a device", (label) => expect(isPersonName(label)).toBe(false));

  it.each(["Person B", "personc", "Chrome Person", "Linus on call"])(
    "takes %s for a person",
    (label) => expect(isPersonName(label)).toBe(true),
  );
});

describe("marksRead", () => {
  const laptop = { sessionId: "laptop", label: "Person B" };
  const colleague = { sessionId: "other", label: "Person C" };

  it("keeps a person's result new until they have seen it, on any of their devices", () => {
    expect(marksRead(laptop, colleague)).toBe(false);
    expect(marksRead(laptop, { sessionId: "tablet", label: "Safari on iOS" })).toBe(false);
    expect(marksRead(laptop, laptop)).toBe(true);
    expect(marksRead(laptop, { sessionId: "phone", label: "Person B" })).toBe(true);
  });

  it("keeps a schedule's result new until whoever made it has seen it", () => {
    const run = scheduleClientOrigin("task", "Nightly check", laptop);
    expect(marksRead(run, colleague)).toBe(false);
    expect(marksRead(run, { sessionId: "phone", label: "Person B" })).toBe(true);
    // A schedule that a scheduled agent made belongs to the same person.
    expect(scheduleClientOrigin("next", "Follow up", run).maker).toEqual(laptop);
  });

  it("lets anyone read what has no person to come back for it", () => {
    expect(marksRead(scheduleClientOrigin("task", "Nightly check"), colleague)).toBe(true);
    expect(marksRead({ sessionId: "gone", label: "N5 Code Desktop" }, colleague)).toBe(true);
    expect(marksRead(undefined, colleague)).toBe(true);
    expect(marksRead(laptop, undefined)).toBe(true);
  });
});

it("notes who put a thread away, unless it was the person behind it", () => {
  const owner = { sessionId: "laptop", label: "Person B" };
  const colleague = { sessionId: "other", label: "Person C" };
  const away = { ...owner, putAwayBy: "Person C" };
  expect(putAway(owner, colleague)).toEqual({ createdByClient: away });
  expect(putAway(away, { sessionId: "phone", label: "Person B" })).toEqual({
    createdByClient: owner,
  });
  // The machine tidies up old threads by itself.
  expect(putAway(away, undefined)).toEqual({ createdByClient: owner });
  expect(putAway(undefined, colleague)).toEqual({});
});
