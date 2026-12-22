import { describe, expect, it } from "vite-plus/test";

import {
  collectPeople,
  initialsOf,
  isPersonName,
  type PersonSession,
  type PersonThread,
} from "./teamPeople";

const session = (name: string, patch: Partial<PersonSession> = {}): PersonSession => ({
  name,
  connected: true,
  current: false,
  device: "Desktop",
  box: "box-1",
  seenAt: 100,
  ...patch,
});
const thread = (by: string, at: number, now = false): PersonThread<string> => ({
  by,
  at,
  now,
  thread: `${by}@${at}`,
});

describe("collectPeople", () => {
  it("merges a person's devices and boxes, and keeps what they work on now apart", () => {
    const people = collectPeople(
      [
        session("ada", { current: true }),
        session("ada", { device: "Phone", box: "box-2" }),
        session("ada", { device: "Old laptop", connected: false }),
      ],
      [thread("ada", 10, true), thread("ada", 20)],
      0,
    );
    expect(people).toEqual([
      {
        name: "ada",
        online: true,
        you: true,
        devices: ["Desktop", "Phone"],
        boxes: ["box-1", "box-2"],
        seenAt: 100,
        now: ["ada@10"],
        latest: "ada@20",
      },
    ]);
  });

  it("puts busy people first and leaves out who was not seen since", () => {
    const people = collectPeople(
      [
        session("online"),
        session("gone", { connected: false, seenAt: 5 }),
        session("recent", { connected: false, seenAt: 60 }),
      ],
      [thread("busy", 1, true), thread("", 2, true)],
      50,
    );
    expect(people.map((person) => person.name)).toEqual(["busy", "online", "recent", ""]);
  });

  it("ignores finished threads nobody is recorded for", () => {
    expect(collectPeople([], [thread("", 90)], 50)).toEqual([]);
  });
});

describe("initialsOf", () => {
  it.each([
    ["personb", "P"],
    ["Person B", "PB"],
    ["person.b", "PB"],
    ["Person de la Côte", "PC"],
    ["", ""],
  ])("shortens %s to %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});

describe("isPersonName", () => {
  // Counting the app's own machine as a person made a laptop say it was shared.
  it("takes the desktop app's own name for a device", () => {
    expect(isPersonName("N5 Code Desktop")).toBe(false);
    expect(isPersonName("T3 Code Desktop")).toBe(false);
    expect(isPersonName(undefined)).toBe(false);
    expect(isPersonName("Person B")).toBe(true);
  });
});
