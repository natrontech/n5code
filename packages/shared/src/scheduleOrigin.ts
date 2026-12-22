/**
 * Natron: a thread a scheduled task starts carries the task as its client origin, so every
 * client can tell schedule runs apart from people's threads without a new column.
 */
const PREFIX = "schedule:";

export const scheduleClientOrigin = (taskId: string, title: string) => ({
  sessionId: `${PREFIX}${taskId}`,
  label: title,
});

/** Starts a schedule's last error when a check skipped the run: a note, not a failure. */
export const SCHEDULE_SKIPPED = "Skipped: ";

/** The scheduled task id behind a client origin, or null when a person started it. */
export const scheduledTaskIdOfOrigin = (
  origin: { readonly sessionId: string } | null | undefined,
): string | null =>
  origin != null && origin.sessionId.startsWith(PREFIX)
    ? origin.sessionId.slice(PREFIX.length)
    : null;

/** How tools and commits name who asked: the person's label, or "schedule: <task title>". */
export const requesterLabel = (origin: { readonly sessionId: string; readonly label: string }) =>
  scheduledTaskIdOfOrigin(origin) === null ? origin.label : `schedule: ${origin.label}`;

/**
 * Whether this client's person started it: from this session, or from another device that came
 * in under the same ssh name. A schedule named like a person is still a schedule.
 */
export const isOwnOrigin = (
  origin: { readonly sessionId: string; readonly label: string } | null | undefined,
  own: { readonly sessionId: string | null; readonly name: string | null },
): boolean =>
  origin != null &&
  scheduledTaskIdOfOrigin(origin) === null &&
  (origin.sessionId === own.sessionId || (own.name !== null && origin.label === own.name));
