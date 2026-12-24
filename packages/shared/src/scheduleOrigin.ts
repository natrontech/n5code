/**
 * Natron: a thread a scheduled task starts carries the task as its client origin, so every
 * client can tell schedule runs apart from people's threads without a new column.
 */
const PREFIX = "schedule:";

interface Client {
  readonly sessionId: string;
  readonly label: string;
}

interface Origin extends Client {
  readonly maker?: Client | undefined;
  readonly startedBy?: Client | undefined;
  readonly putAwayBy?: string | undefined;
}

export const scheduleClientOrigin = (
  taskId: string,
  title: string,
  creator?: Origin,
  startedBy?: Client,
) => {
  const maker = personBehind(creator);
  return {
    sessionId: `${PREFIX}${taskId}`,
    label: title,
    ...(maker ? { maker: { sessionId: maker.sessionId, label: maker.label } } : {}),
    ...(startedBy ? { startedBy } : {}),
  };
};

/** Starts a schedule's last error when a check skipped the run: a note, not a failure. */
export const SCHEDULE_SKIPPED = "Skipped: ";

/** A schedule's last error when its run was stopped: by a person, or by the machine's time limit. */
export const SCHEDULE_STOPPED = "The run was stopped.";
export const scheduleTimeLimitReason = (minutes: number) =>
  `Stopped after ${minutes} ${minutes === 1 ? "minute" : "minutes"} of work, the limit for scheduled runs on this machine.`;

export const wasScheduleStopped = (lastRunError: string | null): boolean =>
  lastRunError !== null &&
  (lastRunError === SCHEDULE_STOPPED || lastRunError.startsWith("Stopped after "));

/** The scheduled task id behind a client origin, or null when a person started it. */
export const scheduledTaskIdOfOrigin = (
  origin: { readonly sessionId: string } | null | undefined,
): string | null =>
  origin != null && origin.sessionId.startsWith(PREFIX)
    ? origin.sessionId.slice(PREFIX.length)
    : null;

/** The client a person used: to start it, by hand too, or to make the schedule that did. */
export const personBehind = (origin: Origin | null | undefined): Client | null | undefined =>
  scheduledTaskIdOfOrigin(origin) === null ? origin : (origin?.startedBy ?? origin?.maker);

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
 * threads and the runs of schedules they made. What needs someone is for everyone when no named
 * person stands behind it: a schedule's run, or a device without a name, which may never be back.
 */
export const concernsPerson = (
  origin: Origin | null | undefined,
  own: {
    readonly sessionId: string | null;
    readonly name: string | null;
    readonly shared: boolean;
  },
  finished: boolean,
): boolean => {
  // Nobody recorded, or not known yet who this is: better one alert too many.
  if (!own.shared || own.sessionId === null || origin == null) return true;
  return (
    isOwnOrigin(personBehind(origin), own) ||
    (!finished && (scheduledTaskIdOfOrigin(origin) !== null || !isPersonName(origin.label)))
  );
};

/** What devices without a name are called, before and since N5: the app, or a browser and system. */
const DEVICE_NAME =
  /^(?:(?:N5|T3) Code (?:Desktop|Web|Mobile|client)|(?:.+ on )?(?:macOS|iOS|Windows|Linux|Android|ChromeOS)|Chrome|Safari|Firefox|Edge|Opera|Electron)$/;

export const isPersonName = (label: string | undefined): label is string =>
  Boolean(label) && !DEVICE_NAME.test(label ?? "");

/**
 * Whether opening a thread marks it read. The mark is one per thread, so a result a named person
 * asked for, or their schedule, stays new until they have seen it, whoever looks first. Anything
 * else has no owner who could come back for it.
 */
export const marksRead = (
  origin: Origin | null | undefined,
  visitor: Client | undefined,
): boolean => {
  const person = personBehind(origin);
  return (
    visitor === undefined ||
    !isPersonName(person?.label) ||
    isOwnOrigin(person, { sessionId: visitor.sessionId, name: visitor.label })
  );
};

/**
 * A thread's origin once someone settled, snoozed or archived it. When that wasn't the person
 * behind it, it says who did, so a result they haven't seen stays in their inbox.
 */
export const putAway = (
  origin: Origin | null | undefined,
  by: Client | undefined,
): { readonly createdByClient?: Origin } => {
  if (origin == null) return {};
  const { putAwayBy: _before, ...rest } = origin;
  return {
    createdByClient: marksRead(origin, by) || !by ? rest : { ...rest, putAwayBy: by.label },
  };
};
