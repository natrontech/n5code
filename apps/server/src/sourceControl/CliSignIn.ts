import {
  SourceControlSignInError,
  type SourceControlSignInFailure,
  type SourceControlSignInInput,
  type SourceControlSignInPrompt,
  type SourceControlSignInResult,
} from "@t3tools/contracts/sourceControl";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Clock from "effect/Clock";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FiberMap from "effect/FiberMap";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { adoptGitAuthor } from "./adoptGitAuthor.ts";

/**
 * Natron: the sign-ins that print a code for any browser, by provider. The extra GitHub scopes let
 * agents push workflow changes and register the box's commit signing key.
 */
const COMMANDS: Readonly<Record<string, ReadonlyArray<string>>> = {
  github:
    "gh auth login --web --git-protocol https --skip-ssh-key --scopes workflow,admin:ssh_signing_key --hostname".split(
      " ",
    ),
  gitlab: "glab auth login --device --git-protocol https --api-protocol https --hostname".split(
    " ",
  ),
};

/** A bare hostname, so it can't pass for another option of the CLI. */
const HOST = /^[a-z0-9][a-z0-9.-]*$/i;

/** The code and page a CLI printed, or null until both are there. */
export function readSignInPrompt(output: string) {
  const userCode = /[Oo]ne-time code\W+([A-Z0-9][A-Z0-9-]{5,})\b/.exec(output)?.[1];
  const verificationUri = /https:\/\/\S+/.exec(output)?.[0];
  return userCode === undefined || verificationUri === undefined
    ? null
    : { userCode, verificationUri };
}

const lastLine = (output: string) => output.trim().split("\n").at(-1)?.trim();

const failure = (
  input: SourceControlSignInInput,
  reason: SourceControlSignInFailure,
  detail: string,
) => new SourceControlSignInError({ provider: input.provider, host: input.host, reason, detail });

/** Signs the machine's own CLI in, so agents' shells and T3 use the same account. */
export const make = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  // One sign-in per host: a newer one, a cancel or a shutdown ends the CLI that waits.
  const running = yield* FiberMap.make<
    string,
    SourceControlSignInResult,
    SourceControlSignInError
  >();
  const keyOf = (input: SourceControlSignInInput) => `${input.provider}:${input.host}`;

  const run = Effect.fn("CliSignIn.run")(function* (
    input: SourceControlSignInInput,
    command: ReadonlyArray<string>,
    prompt: Deferred.Deferred<SourceControlSignInPrompt, SourceControlSignInError>,
    said: { text: string },
  ) {
    const [cli = "", ...args] = command;
    // Both CLIs prefer the keychain, which ssh sessions on a Mac can't read. A box that people and
    // jobs also use over ssh sets this, so one sign-in serves all of them.
    const inFile = (yield* HostProcess.Environment).NATRON_SIGN_IN_TO_FILE?.trim() === "1";
    const unusable = () => failure(input, "failed", `${cli} could not run on this machine.`);
    const child = yield* spawner
      .spawn(
        ChildProcess.make(cli, [...args, input.host, ...(inFile ? ["--insecure-storage"] : [])], {
          stdin: "ignore",
          env: { NO_COLOR: "1" },
          extendEnv: true,
        }),
      )
      .pipe(Effect.mapError(unusable));
    // The CLIs don't say when a code lapses; they end by themselves then.
    const expiresAt = (yield* Clock.currentTimeMillis) + 15 * 60_000;
    yield* child.all.pipe(
      Stream.decodeText(),
      Stream.runForEach((chunk) => {
        said.text += chunk;
        const found = readSignInPrompt(said.text);
        return found === null ? Effect.void : Deferred.succeed(prompt, { ...found, expiresAt });
      }),
      Effect.mapError(unusable),
    );
    if (Number(yield* child.exitCode.pipe(Effect.mapError(unusable))) !== 0) {
      return yield* failure(input, "failed", lastLine(said.text) || `${cli} did not sign in.`);
    }
    yield* adoptGitAuthor(cli, input).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    );
    return { account: /Logged in as (\S+)/.exec(said.text)?.[1] ?? input.host };
  });

  return {
    start: Effect.fn("CliSignIn.start")(function* (input: SourceControlSignInInput) {
      const command = COMMANDS[input.provider];
      if (command === undefined || !HOST.test(input.host)) {
        return yield* failure(input, "unsupported", `Sign in to ${input.host} in a terminal.`);
      }
      const said = { text: "" };
      const prompt = yield* Deferred.make<SourceControlSignInPrompt, SourceControlSignInError>();
      yield* FiberMap.run(
        running,
        keyOf(input),
        run(input, command, prompt, said).pipe(
          Effect.scoped,
          Effect.tapError((error) => Deferred.fail(prompt, error)),
        ),
      );
      return yield* Deferred.await(prompt).pipe(
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () =>
            FiberMap.remove(running, keyOf(input)).pipe(
              Effect.andThen(
                Effect.failSync(() =>
                  failure(input, "failed", lastLine(said.text) || `${input.host} did not answer.`),
                ),
              ),
            ),
        }),
      );
    }),
    wait: Effect.fn("CliSignIn.wait")(function* (input: SourceControlSignInInput) {
      const fiber = yield* FiberMap.get(running, keyOf(input));
      if (Option.isNone(fiber)) {
        return yield* failure(input, "not-started", "This sign-in has ended. Start it again.");
      }
      const exit = yield* Fiber.await(fiber.value);
      return yield* Exit.hasInterrupts(exit)
        ? Effect.fail(failure(input, "cancelled", "This sign-in was cancelled."))
        : exit;
    }),
    cancel: (input: SourceControlSignInInput) => FiberMap.remove(running, keyOf(input)),
  };
});
