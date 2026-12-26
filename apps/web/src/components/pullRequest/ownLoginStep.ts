import type { PullRequestDetail } from "@t3tools/contracts/pullRequest";

/**
 * What a person has to do under their own login on the host, because the account a box shares may
 * not: approve a pull request that needs a review, or merge it. Null when N5 can do it itself.
 */
export function ownLoginStep(
  detail: Pick<
    PullRequestDetail,
    "state" | "isDraft" | "mergeability" | "reviewDecision" | "viewerPermissions"
  >,
): "approve" | "merge" | null {
  if (detail.state !== "open" || detail.isDraft || detail.mergeability === "conflicting")
    return null;
  const { actions, requestReviewers, verdicts } = detail.viewerPermissions;
  // An account without write access reads someone else's repository, where none of us can merge.
  if (!requestReviewers) return null;
  if (detail.reviewDecision === "review-required" && !verdicts.includes("approve"))
    return "approve";
  return actions.includes("merge") ? null : "merge";
}
