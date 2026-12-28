import { RunId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { expect, it } from "vite-plus/test";

import { limitResumesAt, resolveThreadListStatus } from "./threadStatus.ts";

const resetAt = "2026-12-23T04:00:00.000Z";

const limited = {
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  runtime: {
    status: "failed" as const,
    activeRunId: null,
    providerInstanceId: ProviderInstanceId.make("claudeAgent"),
    providerName: "Claude",
    lastError: "Usage limit reached",
    lastErrorClass: "usage_limit" as const,
    usageLimitResetAt: resetAt,
    updatedAt: "2026-12-23T01:00:00.000Z",
  },
};

it("needs nobody while a limited thread resumes by itself", () => {
  const recovery = { runId: RunId.make("run"), resetAt, autoResume: true };
  expect(resolveThreadListStatus(limited)).toBe("limited");

  const resuming = { ...limited, limitRecovery: recovery };
  expect(resolveThreadListStatus(resuming)).toBe("waiting");
  expect(limitResumesAt(resuming)).toBe(resetAt);

  const off = { ...limited, limitRecovery: { ...recovery, autoResume: false } };
  expect(resolveThreadListStatus(off)).toBe("limited");
  // A later limit has its own reset, which nothing resumes yet.
  const older = { ...recovery, resetAt: "2026-12-22T04:00:00.000Z" };
  expect(resolveThreadListStatus({ ...limited, limitRecovery: older })).toBe("limited");
});
