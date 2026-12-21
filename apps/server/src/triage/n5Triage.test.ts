import { assert, describe, it } from "@effect/vitest";

import { n5TriageRules } from "./n5Triage.ts";

describe("n5TriageRules", () => {
  it("files in the private project when one is set", () => {
    const rules = n5TriageRules("example/tracker");
    assert.include(rules, "glab issue create -R example/tracker --label triage");
    assert.notInclude(rules, "File nothing");
  });

  it("files nothing without a project", () => {
    const rules = n5TriageRules("");
    assert.include(rules, "File nothing");
    assert.notInclude(rules, "glab issue create");
  });
});
