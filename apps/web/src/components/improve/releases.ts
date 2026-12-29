import { useAtomValue } from "@effect/atom-react";
import { cliReleaseIndexPageUrl } from "@t3tools/shared/cliRelease";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { getLocalStorageItem, setLocalStorageItem } from "~/hooks/useLocalStorage";
import { groupChanges, readNotes } from "./changes";
import type { Release } from "./improvements";

const GitHubReleases = Schema.Array(
  Schema.Struct({
    tag_name: Schema.String,
    created_at: Schema.String,
    published_at: Schema.NullOr(Schema.String),
    body: Schema.NullOr(Schema.String),
  }),
);
const decodeReleases = Schema.decodeUnknownPromise(GitHubReleases);

const KEPT_KEY = "n5:releases";

async function askGitHub(signal: AbortSignal) {
  const response = await fetch(cliReleaseIndexPageUrl(1, 10), { signal });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
  return decodeReleases(await response.json());
}

/**
 * Without a sign-in GitHub allows 60 requests an hour per internet address, and an office shares
 * one. When it refuses, the last answer stands in.
 */
export async function fetchReleases(signal: AbortSignal): Promise<ReadonlyArray<Release>> {
  const answer = await askGitHub(signal).catch(() => null);
  if (answer !== null) {
    try {
      setLocalStorageItem(KEPT_KEY, answer, GitHubReleases);
    } catch {
      // A full storage only costs the stand-in.
    }
  }
  const releases = answer ?? getLocalStorageItem(KEPT_KEY, GitHubReleases);
  if (releases === null) throw new Error("GitHub did not answer, and no answer is kept.");
  return releases.flatMap(({ tag_name, created_at, published_at, body }) =>
    published_at === null
      ? []
      : {
          version: tag_name.replace(/^v/, ""),
          commitAt: created_at,
          publishedAt: published_at,
          groups: groupChanges([readNotes(body ?? "")]),
        },
  );
}

/** Leaving and coming back asks once. */
const releasesAtom = Atom.make(
  Effect.tryPromise({ try: fetchReleases, catch: (cause) => ({ cause }) }),
).pipe(Atom.setIdleTTL(5 * 60_000), Atom.withLabel("web-n5-releases"));

/** N5's newest releases, newest first. Null while they load, empty when GitHub is out of reach. */
export function useReleases(): ReadonlyArray<Release> | null {
  const result = useAtomValue(releasesAtom);
  return AsyncResult.getOrElse(result, () => (result._tag === "Failure" ? [] : null));
}
