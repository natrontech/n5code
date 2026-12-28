import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";

/**
 * Natron: an idea for N5 is a one-time schedule that is paused. So everyone on the box sees it, its
 * agents reach it with the tools for schedules, and it needs no storage of its own.
 */
const PREFIX = "Idea: ";
const FIRST_LINE_CHARS = 120;

type Task = Pick<ScheduledTask, "title" | "enabled" | "schedule">;

export const isIdea = ({ title, enabled, schedule }: Task) =>
  title.startsWith(PREFIX) && !enabled && schedule.type === "once";

export const firstLine = (text: string) => (text.split("\n")[0] ?? text).slice(0, FIRST_LINE_CHARS);
export const ideaTitle = (text: string) => `${PREFIX}${firstLine(text)}`;

const turnOf = ({ schedule }: Task) => (schedule.type === "once" ? Date.parse(schedule.runAt) : 0);

/** The ideas in the order the loop takes them: when each would run says its turn. */
export const listIdeas = <A extends Task>(tasks: ReadonlyArray<A>): ReadonlyArray<A> =>
  tasks.filter(isIdea).toSorted((left, right) => turnOf(left) - turnOf(right));

/** A time that puts an idea before all others. */
export const firstTurn = (ideas: ReadonlyArray<Task>, now: number) =>
  new Date(Math.min(now, ...ideas.map(turnOf)) - 1000).toISOString();
