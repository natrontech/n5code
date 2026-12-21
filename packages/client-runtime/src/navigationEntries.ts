import { msg } from "gt-i18n";

export const OPTIONAL_NAVIGATION_ENTRIES = [
  "team",
  "scheduledTasks",
  "pullRequests",
  "issues",
  "usage",
] as const;

export const NAVIGATION_ENTRY_LABELS = {
  team: msg({ context: "sidebar link: who is connected and working" })`Team`,
  scheduledTasks: msg("Scheduled tasks"),
  pullRequests: msg("Pull requests"),
  issues: msg({ context: "sidebar link to the list of issues" })`Issues`,
  usage: msg("Usage"),
};
