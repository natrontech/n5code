import { describe, expect, it } from "vite-plus/test";

import { ownLoginStep } from "./ownLoginStep";

const open = {
  state: "open",
  isDraft: false,
  mergeability: "mergeable",
  reviewDecision: null,
  viewerPermissions: {
    actions: ["merge"],
    comment: true,
    resolve: true,
    verdicts: ["approve", "comment"],
    requestReviewers: true,
  },
} as const;
const may = (permissions: Partial<Parameters<typeof ownLoginStep>[0]["viewerPermissions"]>) => ({
  viewerPermissions: { ...open.viewerPermissions, ...permissions },
});

describe("ownLoginStep", () => {
  it("leaves what the shared account may do to N5", () => {
    expect(ownLoginStep(open)).toBeNull();
    expect(ownLoginStep({ ...open, reviewDecision: "review-required" })).toBeNull();
  });

  it("asks a person to merge or approve what the shared account may not", () => {
    expect(ownLoginStep({ ...open, ...may({ actions: [] }) })).toBe("merge");
    const ownPullRequest = { ...open, ...may({ verdicts: ["comment"] }) };
    expect(ownLoginStep({ ...ownPullRequest, reviewDecision: "review-required" })).toBe("approve");
    expect(ownLoginStep({ ...ownPullRequest, reviewDecision: "approved" })).toBeNull();
  });

  it("stays quiet where nobody of us could merge", () => {
    const blocked = { ...open, ...may({ actions: [] }) };
    expect(ownLoginStep({ ...blocked, isDraft: true })).toBeNull();
    expect(ownLoginStep({ ...blocked, state: "merged" })).toBeNull();
    expect(ownLoginStep({ ...blocked, mergeability: "conflicting" })).toBeNull();
    const foreign = may({ actions: [], requestReviewers: false });
    expect(ownLoginStep({ ...open, ...foreign })).toBeNull();
  });
});
