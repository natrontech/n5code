import { describe, expect, it } from "vite-plus/test";

import { firstTurn, ideaTitle, isIdea, listIdeas } from "./ideas";

const once = (title: string, runAt: string, enabled = false) => ({
  title,
  enabled,
  schedule: { type: "once" as const, runAt },
});

describe("ideas", () => {
  it("are paused one-time schedules with their name", () => {
    expect(isIdea(once(ideaTitle("Bigger\nand better"), "2026-12-24T10:00:00Z"))).toBe(true);
    expect(ideaTitle("Bigger\nand better")).toBe("Idea: Bigger");
    expect(isIdea(once("Idea: started by hand", "2026-12-24T10:00:00Z", true))).toBe(false);
    expect(isIdea(once("Upgrade the box", "2026-12-24T10:00:00Z"))).toBe(false);
    const loop = { type: "interval" as const, everyMs: 60_000 };
    expect(isIdea({ title: "Idea: loop", enabled: false, schedule: loop })).toBe(false);
  });

  it("go in the order of their turns, and one can go first", () => {
    const second = once("Idea: b", "2026-12-24T11:00:00Z");
    const first = once("Idea: a", "2026-12-24T10:00:00+00:00");
    expect(listIdeas([second, first])).toEqual([first, second]);
    const now = Date.parse("2026-12-24T12:00:00Z");
    expect(firstTurn([second, first], now)).toBe("2026-12-24T09:59:59.000Z");
    expect(firstTurn([], now)).toBe("2026-12-24T11:59:59.000Z");
  });
});
