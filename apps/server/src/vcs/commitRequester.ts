import * as Context from "effect/Context";

/** Natron: who clicked Commit. A shared machine commits as one account, so its git hook adds this. */
export const CommitRequester = Context.Reference<string | null>(
  "natron/vcs/commitRequester/CommitRequester",
  { defaultValue: () => null },
);

export const commitRequesterEnv = (requester: string | null): NodeJS.ProcessEnv =>
  requester === null ? {} : { NATRON_REQUESTED_BY: requester };
