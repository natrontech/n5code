import { useAtomValue } from "@effect/atom-react";
import { cliReleaseIndexPageUrl } from "@t3tools/shared/cliRelease";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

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

async function fetchReleases(signal: AbortSignal): Promise<ReadonlyArray<Release>> {
  const response = await fetch(cliReleaseIndexPageUrl(1, 10), { signal });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
  const releases = await decodeReleases(await response.json());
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

/** GitHub allows 60 of these an hour without a sign-in, so leaving and coming back asks once. */
const releasesAtom = Atom.make(
  Effect.tryPromise({ try: fetchReleases, catch: (cause) => ({ cause }) }),
).pipe(Atom.setIdleTTL(5 * 60_000), Atom.withLabel("web-n5-releases"));

/** N5's newest releases, newest first. Null while they load, empty when GitHub is out of reach. */
export function useReleases(): ReadonlyArray<Release> | null {
  const result = useAtomValue(releasesAtom);
  return AsyncResult.getOrElse(result, () => (result._tag === "Failure" ? [] : null));
}
