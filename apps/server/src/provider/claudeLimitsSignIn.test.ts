import { describe, expect, it } from "@effect/vitest";

import type { ClaudeCapabilitiesProbe } from "./ClaudeProvider.ts";
import {
  claudeLimitsSignIn,
  claudeTokenEndedMessage,
  withClaudeLimits,
} from "./claudeLimitsSignIn.ts";

const probe = (available: boolean): ClaudeCapabilitiesProbe => ({
  email: undefined,
  subscriptionType: undefined,
  tokenSource: undefined,
  apiKeySource: undefined,
  apiProvider: undefined,
  slashCommands: [],
  usage: { rate_limits_available: available, rate_limits: null },
});

describe("claudeLimitsSignIn", () => {
  it("keeps the limits' sign-in apart from the token and from Claude's own folder", () => {
    const environment = { CLAUDE_CODE_OAUTH_TOKEN: "token", PATH: "/bin" };
    expect(claudeLimitsSignIn(environment, "/home/box/.claude")).toEqual({
      directory: "/home/box/.claude-limits",
      environment: { CLAUDE_CONFIG_DIR: "/home/box/.claude-limits", PATH: "/bin" },
    });
    expect(environment.CLAUDE_CODE_OAUTH_TOKEN).toBe("token");
  });

  it("changes nothing for a normal sign-in", () => {
    expect(claudeLimitsSignIn({ PATH: "/bin" }, "/home/me/.claude")).toBeUndefined();
  });

  it("asks for a new token only where Claude runs on one", () => {
    expect(claudeTokenEndedMessage({ CLAUDE_CODE_OAUTH_TOKEN: "token" })).toContain("setup-token");
    expect(claudeTokenEndedMessage({ CLAUDE_CODE_OAUTH_TOKEN: " " })).toBeUndefined();
  });

  it("takes only limits that could be read", () => {
    const token = { ...probe(false), subscriptionType: "team" };
    expect(withClaudeLimits(token, undefined)).toBe(token);
    expect(withClaudeLimits(token, probe(false))).toBe(token);
    const merged = withClaudeLimits(token, { ...probe(true), subscriptionType: "max" });
    expect(merged.usage?.rate_limits_available).toBe(true);
    expect(merged.subscriptionType).toBe("team");
  });
});
