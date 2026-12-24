import { describe, expect, it } from "vite-plus/test";

import { errorText, improvePrompt, reportDetails, scrubError, writtenText } from "./reportDetails";

describe("scrubError", () => {
  it("drops what could open something", () => {
    const text = scrubError(
      'GET https://box.test/api/x?token=abc123#frag failed, "secret": "hunter2-long" and Bearer abcdef123',
    );
    expect(text).toBe('GET https://box.test/api/x failed, "secret": "…" and Bearer …');
    expect(scrubError(`id ${"a1".repeat(20)} is gone`)).toBe("id … is gone");
  });

  it("keeps an ordinary message whole, but not endless", () => {
    expect(scrubError("TypeError: x is undefined")).toBe("TypeError: x is undefined");
    expect(scrubError("ab ".repeat(500))).toHaveLength(400);
  });
});

describe("errorText", () => {
  it("reads whatever was thrown", () => {
    const [message, frame] = errorText(new RangeError("too far")).split("\n");
    expect(message).toBe("RangeError: too far");
    expect(/\bat |@/.test(frame ?? "")).toBe(true);
    expect(errorText({ code: 7 })).toBe('{"code":7}');
    expect(errorText(undefined)).toBe("undefined");
    const loop: { self?: unknown } = {};
    loop.self = loop;
    expect(errorText(loop)).toBe("[object Object]");
  });
});

describe("a report", () => {
  it("gives back what a person wrote", () => {
    const text = "The list jumps\n\nSeen in N5 before, too.";
    const spot = { id: "1", label: "Inbox", details: '"Inbox" on /team\nway: nav > button' };
    const details = reportDetails("natron.9.", [spot], [{ at: 0, text: "TypeError: no" }]);
    expect(details).toBe(
      'natron.9.\n\nPointed at:\n- "Inbox" on /team\n  way: nav > button\n\nErrors in the app just before:\n- 1970-01-01T00:00:00.000Z TypeError: no',
    );
    expect(writtenText(improvePrompt(text, details))).toBe(text);
  });

  it("reads a prompt somebody changed by hand", () => {
    expect(writtenText("Just this")).toBe("Just this");
  });
});
