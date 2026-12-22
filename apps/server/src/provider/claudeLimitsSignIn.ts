import type { ClaudeCapabilitiesProbe } from "./ClaudeProvider.ts";

/**
 * Natron: a `claude setup-token` runs Claude but may not read the plan's limits. A second sign-in
 * in a folder of its own reads only those, so threads keep the token. Undefined without a token.
 */
export function claudeLimitsSignIn(environment: NodeJS.ProcessEnv, configDir: string) {
  if (!environment.CLAUDE_CODE_OAUTH_TOKEN?.trim()) return undefined;
  const directory = `${configDir}-limits`;
  const limitsEnvironment: NodeJS.ProcessEnv = { ...environment, CLAUDE_CONFIG_DIR: directory };
  delete limitsEnvironment.CLAUDE_CODE_OAUTH_TOKEN;
  return { directory, environment: limitsEnvironment };
}

/** The token's account and models, with the limits the second sign-in could read. */
export function withClaudeLimits(
  capabilities: ClaudeCapabilitiesProbe,
  limits: ClaudeCapabilitiesProbe | undefined,
): ClaudeCapabilitiesProbe {
  if (!limits?.usage?.rate_limits_available) return capabilities;
  const { usage, usageCheckedAt } = limits;
  return { ...capabilities, usage, ...(usageCheckedAt ? { usageCheckedAt } : {}) };
}
