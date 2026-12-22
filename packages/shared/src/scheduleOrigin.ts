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
 * Whether this client's person started it: from this session, from another device that came in
 * under the same ssh name, or on a machine they are alone on. There the desktop app gets a new
 * session at every start. A schedule named like a person is still a schedule.
 */
export const isOwnOrigin = (
  origin: { readonly sessionId: string; readonly label: string } | null | undefined,
  own: {
    readonly sessionId: string | null;
    readonly name: string | null;
    readonly alone?: boolean;
  },
): boolean =>
  origin != null &&
  scheduledTaskIdOfOrigin(origin) === null &&
  (own.alone === true ||
    origin.sessionId === own.sessionId ||
    (own.name !== null && origin.label === own.name));

/**
 * Whether a thread's news is for this client's person. On a box with others that is their own
 * threads, and a schedule only while it needs someone: everyone would hear of each finished run.
 */
export const concernsPerson = (
  origin: { readonly sessionId: string; readonly label: string } | null | undefined,
  own: {
    readonly sessionId: string | null;
    readonly name: string | null;
    readonly shared: boolean;
  },
  finished: boolean,
): boolean => {
  // Nobody recorded, or not known yet who this is: better one alert too many.
  if (!own.shared || own.sessionId === null || origin == null) return true;
  return scheduledTaskIdOfOrigin(origin) === null ? isOwnOrigin(origin, own) : !finished;
};

/** What devices without a name are called, before and since N5: the app, or a browser and system. */
const DEVICE_NAME =
  /^(?:(?:N5|T3) Code (?:Desktop|Web|Mobile|client)|(?:.+ on )?(?:macOS|iOS|Windows|Linux|Android|ChromeOS)|Chrome|Safari|Firefox|Edge|Opera|Electron)$/;

export const isPersonName = (label: string | undefined): label is string =>
  Boolean(label) && !DEVICE_NAME.test(label ?? "");

/**
 * Whether opening a thread marks it read. The mark is one per thread, so a result a named person
 * asked for stays new until they have seen it, whoever looks first. Anything else has no owner
 * who could come back for it.
 */
export const marksRead = (
  origin: { readonly sessionId: string; readonly label: string } | null | undefined,
  visitor: { readonly sessionId: string; readonly label: string } | undefined,
): boolean =>
  visitor === undefined ||
  origin == null ||
  scheduledTaskIdOfOrigin(origin) !== null ||
  !isPersonName(origin.label) ||
  isOwnOrigin(origin, { sessionId: visitor.sessionId, name: visitor.label });
