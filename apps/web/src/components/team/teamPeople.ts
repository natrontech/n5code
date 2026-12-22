// Natron: one entry per person, merged from the devices they paired and the threads they started.

export interface PersonSession {
  /** Empty for someone else's device without a name. */
  readonly name: string;
  readonly connected: boolean;
  readonly current: boolean;
  readonly device: string;
  readonly box: string;
  /** When it last connected, in epoch milliseconds; 0 when never. */
  readonly seenAt: number;
}

export interface PersonThread<T> {
  /** The starter's name; empty when none is recorded. */
  readonly by: string;
  /** Working or waiting on a person right now. */
  readonly now: boolean;
  readonly at: number;
  readonly thread: T;
}

export interface Person<T> {
  readonly name: string;
  readonly online: boolean;
  readonly you: boolean;
  /** Devices and boxes they are connected with right now. */
  readonly devices: ReadonlyArray<string>;
  readonly boxes: ReadonlyArray<string>;
  readonly seenAt: number;
  readonly now: ReadonlyArray<T>;
  readonly latest: T | null;
}

/** What devices without a name are called, before and since N5: the app, or a browser and system. */
const DEVICE_NAME =
  /^(?:(?:N5|T3) Code (?:Desktop|Web|Mobile|client)|(?:.+ on )?(?:macOS|iOS|Windows|Linux|Android|ChromeOS)|Chrome|Safari|Firefox|Edge|Opera|Electron)$/;

export const isPersonName = (label: string | undefined): label is string =>
  Boolean(label) && !DEVICE_NAME.test(label ?? "");

/** Busy people first, then connected ones, then the rest by when they were last seen. */
export function collectPeople<T>(
  sessions: ReadonlyArray<PersonSession>,
  threads: ReadonlyArray<PersonThread<T>>,
  since: number,
): Person<T>[] {
  const names = new Set(
    [...sessions, ...threads.map(({ by }) => ({ name: by }))].map((s) => s.name),
  );
  return [...names]
    .map((name) => {
      const own = sessions.filter((session) => session.name === name);
      const connected = own.filter((session) => session.connected);
      const started = threads
        .filter((entry) => entry.by === name)
        .toSorted((left, right) => right.at - left.at);
      return {
        name,
        online: connected.length > 0,
        you: own.some((session) => session.current),
        devices: [...new Set(connected.map((session) => session.device))],
        boxes: [...new Set(connected.map((session) => session.box))],
        seenAt: Math.max(0, ...own.map((session) => session.seenAt), started[0]?.at ?? 0),
        now: started.filter((entry) => entry.now).map((entry) => entry.thread),
        latest: started[0]?.thread ?? null,
      };
    })
    .filter((person) =>
      // Without a name, only what is here now matters.
      person.name === ""
        ? person.online || person.now.length > 0
        : person.online || person.now.length > 0 || person.seenAt >= since,
    )
    .toSorted(
      (left, right) =>
        Number(left.name === "") - Number(right.name === "") ||
        Number(right.now.length > 0) - Number(left.now.length > 0) ||
        Number(right.online) - Number(left.online) ||
        right.seenAt - left.seenAt,
    );
}

/** "Person B" and "person.b" are PB; a name of one word is its first letter. */
export function initialsOf(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
  return ends.map((word) => word?.charAt(0).toUpperCase()).join("");
}
