import { describe, expect, it } from "vite-plus/test";

import { findNamedThreadPullRequest } from "./paletteSearch.ts";
import { pullRequestNumber } from "./pullRequestNumber.ts";

describe("pullRequestNumber", () => {
  it("writes GitLab's merge requests with ! and every other number with #", () => {
    expect(pullRequestNumber(7, "https://git.example.com/a/b/-/merge_requests/7")).toBe("!7");
    expect(pullRequestNumber(7, "gitlab.com")).toBe("!7");
    expect(pullRequestNumber(7, "https://github.com/a/gitlab.js/pull/7")).toBe("#7");
    expect(pullRequestNumber(7)).toBe("#7");
  });

  it("finds a thread by the number as shown", () => {
    const linked = [{ number: 7, references: ["group/web#7"] }];
    for (const query of ["!7", "#7", "7", "group/web!7", "group/web#7"]) {
      expect(findNamedThreadPullRequest(query, linked), query).toBe(linked[0]);
    }
    expect(findNamedThreadPullRequest("!8", linked)).toBeUndefined();
  });
});
