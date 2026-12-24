import type { Spot } from "./report";

export interface SeenError {
  readonly at: number;
  readonly text: string;
}

const ERROR_CHARS = 400;

/** An error's text without what can open something: queries, fragments and long keys. */
export const scrubError = (text: string) =>
  text
    .replace(/(https?:\/\/[^\s?#"'`)]*)[?#][^\s"'`)]*/g, "$1")
    .replace(/\b(bearer|token|key|secret|password)(["']?\s*[:= ]\s*["']?)[^\s"',]{6,}/gi, "$1$2…")
    .replace(/[\w-]{32,}/g, "…")
    .slice(0, ERROR_CHARS);

/** An error, or whatever else was thrown or logged, as text. The stack says where it came from. */
export function errorText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) {
    const frames = (value.stack ?? "").split("\n").filter((line) => /^\s*at |@/.test(line));
    return [`${value.name}: ${value.message}`, ...frames.slice(0, 2)].join("\n");
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The part of a report nobody has to type. `seen` says which app, box and window it was. */
export function reportDetails(
  seen: string,
  spots: ReadonlyArray<Spot>,
  errors: ReadonlyArray<SeenError>,
): string {
  const parts = [seen];
  if (spots.length > 0) {
    parts.push(`Pointed at:\n${spots.map(({ details }) => `- ${details}`).join("\n")}`);
  }
  if (errors.length > 0) {
    const lines = errors.map(({ at, text }) => `- ${new Date(at).toISOString()} ${text}`);
    parts.push(`Errors in the app just before:\n${lines.join("\n")}`);
  }
  // A line of its own for each, so none of it can end the list it is in.
  return parts.map((part) => part.replace(/\n(?!- )/g, "\n  ")).join("\n\n");
}

const RULES = "Follow natron/improve.md in this repository.";
const SEEN = "Seen in N5 ";

/** What the agent gets: the rules are in the repository, where everyone can improve them too. */
export const improvePrompt = (text: string, details: string) =>
  `${RULES}\n\n${text}\n\n${SEEN}${details}`;

/** What a person wrote, out of the prompt that has it. */
export function writtenText(prompt: string) {
  const start = prompt.startsWith(RULES) ? RULES.length : 0;
  const end = prompt.lastIndexOf(`\n\n${SEEN}`);
  return prompt.slice(start, end < start ? undefined : end).trim();
}
