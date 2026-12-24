import { expect, it } from "vite-plus/test";

import { failurePosition, readableCheckLog } from "./checkLog";

it("drops GitHub's timestamps and fold markers and colours errors", () => {
  expect(
    readableCheckLog(
      [
        "\uFEFF2026-12-24T13:57:03.6965185Z ##[group]Run tests",
        "2026-12-24T13:57:03.6991038Z 1 failed",
        "2026-12-24T13:57:03.6996967Z ##[endgroup]",
        "2026-12-24T13:57:03.7000000Z ##[end-action id=__run_3;outcome=failure]",
        "2026-12-24T13:57:04.0000000Z ##[error]Process completed with exit code 1.",
      ].join("\n"),
    ),
  ).toBe("Run tests\n1 failed\n\u001b[0;31mProcess completed with exit code 1.\u001b[0m");
});

it("drops GitLab's section markers and stream tags", () => {
  expect(
    readableCheckLog(
      "2026-12-24T13:57:03.123456Z 00O section_start:1766584623:script\r\u001b[0KRunning script\n2026-12-24T13:57:04.123456Z 01E boom\n",
    ),
  ).toBe("Running script\nboom\n");
});

it("finds the last error above the cleanup, and the end without one", () => {
  expect(failurePosition("a\n\u001b[0;31mboom\u001b[0m\ncleanup\ndone")).toBe(0.5);
  expect(failurePosition("a\nb")).toBe(1);
});
