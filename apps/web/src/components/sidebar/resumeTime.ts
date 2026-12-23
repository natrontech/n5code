import { getLocale } from "gt-react";

import { getClientSettings } from "../../hooks/useSettings";
import { formatShortTimestamp, parseTimestampDate } from "../../timestampFormat";

/** Natron: "5:00" today and "Fri 5:00" on another day, since a plan's limits reset within a week. */
export function resumeTime(at: string): string {
  const date = parseTimestampDate(at);
  const time = formatShortTimestamp(at, getClientSettings().timestampFormat);
  if (date === null || date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString(getLocale(), { weekday: "short" })} ${time}`;
}
