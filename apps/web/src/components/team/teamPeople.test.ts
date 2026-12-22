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

  it("lists devices without a name once, while they are connected", () => {
    const people = collectPeople(
      [
        session("", { device: "Chrome · macOS" }),
        session("", { device: "Safari · iOS" }),
        session("", { device: "Firefox · Linux", connected: false }),
      ],
      [],
      0,
    );
    expect(people.map(({ name, devices }) => [name, devices])).toEqual([
      ["", ["Chrome · macOS", "Safari · iOS"]],
    ]);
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
