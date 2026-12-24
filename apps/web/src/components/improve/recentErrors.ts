import { errorText, scrubError, type SeenError } from "./reportDetails";

const KEPT = 10;
const RECENT_MS = 30 * 60_000;
let seen: ReadonlyArray<SeenError> = [];

function remember(...values: ReadonlyArray<unknown>) {
  const text = scrubError(values.map(errorText).join(" "));
  // The same error again, such as one per render, says nothing new.
  if (text.trim() === "" || seen.some((other) => other.text === text)) return;
  seen = [...seen, { at: Date.now(), text }].slice(-KEPT);
}

/** What went wrong in this window in the last half hour. It stays here until somebody sends it. */
export const recentErrors = () => seen.filter(({ at }) => Date.now() - at < RECENT_MS);

/** They were sent or left out, so the next report starts without them. */
export function forgetErrors() {
  seen = [];
}

/** Natron: keeps the last errors, so a report can have them. */
export function startRecentErrors() {
  window.addEventListener("error", (event) => remember(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => remember(event.reason));
  const log = console.error;
  console.error = (...values: unknown[]) => {
    remember(...values);
    log.apply(console, values);
  };
}
