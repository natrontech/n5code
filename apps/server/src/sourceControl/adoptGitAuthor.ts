import type { SourceControlSignInInput } from "@t3tools/contracts/sourceControl";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

const decodeAccount = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      id: Schema.Number,
      login: Schema.optional(Schema.String),
      username: Schema.optional(Schema.String),
    }),
  ),
);

/**
 * Natron: a fresh machine has no author for commits, so Git refuses them. The first account signed
 * in becomes it, with the host's no-reply address; an author that is already set stays.
 */
export const adoptGitAuthor = Effect.fn("adoptGitAuthor")(
  function* (cli: string, { host }: SourceControlSignInInput) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const run = (command: string, args: ReadonlyArray<string>) =>
      spawner.string(ChildProcess.make(command, args, { stdin: "ignore", extendEnv: true }));
    const setting = ["config", "--global"];
    if ((yield* run("git", [...setting, "--includes", "user.email"])).trim() !== "") return;
    const { id, login, username } = yield* decodeAccount(
      yield* run(cli, ["api", "user", "--hostname", host]),
    );
    // GitHub joins the two with a plus, GitLab with a hyphen.
    const name = login ?? username;
    if (name === undefined) return;
    const local = login === undefined ? `${id}-${name}` : `${id}+${name}`;
    yield* run("git", [...setting, "user.name", name]);
    yield* run("git", [...setting, "user.email", `${local}@users.noreply.${host}`]);
  },
  // The sign-in itself worked, so a slow host or a missing Git must not fail it.
  (effect) => effect.pipe(Effect.timeout("10 seconds"), Effect.ignore),
);
