import { ProjectId } from "@t3tools/contracts/baseSchemas";
import type { UpkeepSchedule } from "@t3tools/contracts/upkeep";
import { expect, it } from "vite-plus/test";

import { missingSchedules, suggestedDraft } from "./suggestedSchedules.logic";

const loop: UpkeepSchedule = {
  name: "Loop: server",
  detail: "",
  prompt: "Do one unit of work",
  everyMinutes: 240,
  folder: "/code/server",
};
const mentions: UpkeepSchedule = {
  ...loop,
  name: "Mentions",
  prompt: "Answer one mention",
  everyMinutes: 5,
  gateScript: "/box/mentions.sh",
};

it("offers only what is missing, also after a rename or an edited prompt", () => {
  const both = [loop, mentions];
  expect(missingSchedules(both, [])).toEqual(both);
  expect(missingSchedules(both, [{ title: "Nightly", prompt: loop.prompt }])).toEqual([mentions]);
  expect(missingSchedules(both, [{ title: "Mentions", prompt: "Mine" }])).toEqual([loop]);
});

it("fills the form with the interval and the gate", () => {
  expect(suggestedDraft(mentions, ProjectId.make("project"))).toMatchObject({
    title: "Mentions",
    scheduleMode: "interval",
    intervalMinutes: "5",
    gateScript: "/box/mentions.sh",
    projectId: "project",
  });
});
