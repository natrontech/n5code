import { describe, expect, it } from "vite-plus/test";

import { isOwnOrigin, scheduleClientOrigin } from "./scheduleOrigin.ts";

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
});
