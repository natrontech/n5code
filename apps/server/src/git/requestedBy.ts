import {
  isPersonName,
  personBehind,
  scheduledTaskIdOfOrigin,
} from "@t3tools/shared/scheduleOrigin";

type Origin = Parameters<typeof personBehind>[0];

/** As code: a name can then neither mention an account on the host nor break the text. */
const code = (text: string) => `\`${text.replace(/[`\s]+/g, " ").trim()}\``;
const words = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, " ").toLowerCase();

/**
 * Natron: a pull request's or review's text, ending with who asked for it and in which thread. A
 * shared machine sends all of them with one account, so without this nobody on the host can tell.
 * Unchanged on a machine whose people have no names (a laptop), and when the text says it already.
 */
export const withRequester = (
  body: string,
  origin: Origin,
  threadId: string | undefined,
): string => {
  const person = personBehind(origin)?.label;
  if (!origin || !isPersonName(person)) return body;
  if (words(body).includes(`requested by ${words(person).trim()}`)) return body;
  const schedule =
    scheduledTaskIdOfOrigin(origin) === null ? "" : ` through the schedule ${code(origin.label)}`;
  const thread = threadId === undefined ? "" : ` in N5 thread ${code(threadId)}`;
  return `${body.trimEnd()}\n\nRequested by ${code(person)}${schedule}${thread}.\n`.trimStart();
};
