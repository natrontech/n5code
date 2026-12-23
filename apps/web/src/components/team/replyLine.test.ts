import { expect, it } from "vite-plus/test";

import { replyLine } from "./replyLine";

it("turns a Markdown reply into one plain line", () => {
  expect(
    replyLine("## Done\n\n- **Fixed** the `login` test in [auth.ts](src/auth.ts)\n1. 14 pass"),
  ).toBe("Done Fixed the login test in auth.ts 14 pass");
  expect(replyLine("```sh\n/tmp/a_b_c 2 * 3\n```")).toBe("/tmp/a_b_c 2 * 3");
});
