import { SourceControlProviderKind } from "@t3tools/contracts/sourceControl";
import { describe, expect, it, vi } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import type * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { adoptGitAuthor } from "./adoptGitAuthor.ts";
import * as CliSignIn from "./CliSignIn.ts";

const GH =
  "\n! First copy your one-time code: ABCD-1234\nOpen this URL to continue in your web browser: https://github.com/login/device\n";
const GLAB =
  "- Signing into gitlab.com\n\nFirst copy your one-time code: 0A44L90H\nThen open this URL on any device to authorize: https://gitlab.com/oauth/device\n\nWaiting for authorization...\n";

const github = { provider: SourceControlProviderKind.make("github"), host: "github.com" };

/** A process that already ended, having printed `output`. */
const ended = (output: string) =>
  ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(2),
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
    exitStatus: Effect.succeed({ _tag: "Exited", code: ChildProcessSpawner.ExitCode(0) }),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    unref: Effect.succeed(Effect.void),
    stdin: Sink.drain,
    stdout: Stream.make(output).pipe(Stream.encodeText),
    stderr: Stream.empty,
    all: Stream.empty,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
  });

/** A CLI that prints `before`, waits for the person, then prints `after` and ends with `code`. */
const cli = (options: {
  readonly after: string;
  readonly code: number;
  readonly approved: Deferred.Deferred<void>;
  readonly runs: Array<ReadonlyArray<string>>;
}) =>
  ChildProcessSpawner.make((command) => {
    const { command: name, args } = command as ChildProcess.StandardCommand;
    options.runs.push([name, ...args.map(String)]);
    const all = Stream.make(GH).pipe(
      Stream.concat(
        Stream.fromEffect(Deferred.await(options.approved).pipe(Effect.as(options.after))),
      ),
      Stream.encodeText,
    );
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(options.code)),
        exitStatus: Effect.succeed({
          _tag: "Exited",
          code: ChildProcessSpawner.ExitCode(options.code),
        }),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        unref: Effect.succeed(Effect.void),
        stdin: Sink.drain,
        stdout: Stream.empty,
        stderr: all,
        all,
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
      }),
    );
  });

const signIn = Effect.fnUntraced(function* (after: string, code: number) {
  const approved = yield* Deferred.make<void>();
  const runs: Array<ReadonlyArray<string>> = [];
  const service = yield* CliSignIn.make.pipe(
    Effect.provideService(
      ChildProcessSpawner.ChildProcessSpawner,
      cli({ after, code, approved, runs }),
    ),
  );
  return { approve: Deferred.succeed(approved, undefined), runs, service };
});

describe("adoptGitAuthor", () => {
  it.effect.each([
    {
      label: "GitHub's no-reply address",
      cli: "gh",
      host: "github.com",
      current: "",
      account: '{"id":7,"login":"natron-bot"}',
      email: "7+natron-bot@users.noreply.github.com",
    },
    {
      label: "GitLab's no-reply address",
      cli: "glab",
      host: "gitlab.com",
      current: "",
      account: '{"id":7,"username":"natron-bot"}',
      email: "7-natron-bot@users.noreply.gitlab.com",
    },
    {
      label: "nothing over an author that is set",
      cli: "gh",
      host: "github.com",
      current: "someone@example.com\n",
      account: '{"id":7,"login":"natron-bot"}',
      email: null,
    },
    {
      label: "nothing when the host does not answer",
      cli: "gh",
      host: "github.com",
      current: "",
      account: "",
      email: null,
    },
  ])("writes $label", ({ cli: name, host, current, account, email }) =>
    Effect.gen(function* () {
      const written: Array<ReadonlyArray<string>> = [];
      const spawner = ChildProcessSpawner.make((command) => {
        const { command: program, args } = command as ChildProcess.StandardCommand;
        if (program === name) return Effect.succeed(ended(account));
        if (args.includes("--includes")) return Effect.succeed(ended(current));
        written.push(args.slice(-2).map(String));
        return Effect.succeed(ended(""));
      });
      yield* adoptGitAuthor(name, { ...github, host }).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      );
      expect(written).toEqual(
        email === null
          ? []
          : [
              ["user.name", "natron-bot"],
              ["user.email", email],
            ],
      );
    }),
  );
});

describe("CliSignIn", () => {
  it("reads the code and page either CLI prints", () => {
    expect(CliSignIn.readSignInPrompt(GH)).toEqual({
      userCode: "ABCD-1234",
      verificationUri: "https://github.com/login/device",
    });
    expect(CliSignIn.readSignInPrompt(GLAB)).toEqual({
      userCode: "0A44L90H",
      verificationUri: "https://gitlab.com/oauth/device",
    });
    expect(
      CliSignIn.readSignInPrompt(
        "! One-time code (ABCD-1234) copied to clipboard\nOpen this URL: https://github.com/login/device\n",
      )?.userCode,
    ).toBe("ABCD-1234");
    expect(CliSignIn.readSignInPrompt("First copy your one-time code: ABCD-1234\n")).toBeNull();
  });

  it.effect("hands over the code, then the account once the person approved", () =>
    Effect.gen(function* () {
      const { approve, runs, service } = yield* signIn("✓ Logged in as natron-bot\n", 0);
      expect((yield* service.start(github)).userCode).toBe("ABCD-1234");
      expect(runs[0]?.slice(0, 3)).toEqual(["gh", "auth", "login"]);
      expect(runs[0]?.at(-1)).toBe("github.com");
      const waiting = yield* Effect.forkChild(service.wait(github));
      yield* Effect.yieldNow;
      yield* approve;
      expect(yield* Fiber.join(waiting)).toEqual({ account: "natron-bot" });
    }).pipe(Effect.scoped),
  );

  it.effect("keeps the login in a file where the box asks for it", () =>
    Effect.gen(function* () {
      const laptop = yield* signIn("", 0);
      yield* laptop.service.start(github);
      expect(laptop.runs[0]).not.toContain("--insecure-storage");

      vi.stubEnv("NATRON_SIGN_IN_TO_FILE", "1");
      const box = yield* signIn("", 0);
      yield* box.service.start(github);
      expect(box.runs[0]?.slice(-3)).toEqual(["--hostname", "github.com", "--insecure-storage"]);
    }).pipe(Effect.scoped, Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))),
  );

  it.effect("says why it failed, and ends when cancelled", () =>
    Effect.gen(function* () {
      const { approve, service } = yield* signIn("error: access denied\n", 1);
      yield* service.start(github);
      const waiting = yield* Effect.forkChild(Effect.flip(service.wait(github)));
      yield* Effect.yieldNow;
      yield* approve;
      expect((yield* Fiber.join(waiting)).detail).toBe("error: access denied");

      const second = yield* signIn("", 0);
      yield* second.service.start(github);
      const cancelled = yield* Effect.forkChild(Effect.flip(second.service.wait(github)));
      yield* Effect.yieldNow;
      yield* second.service.cancel(github);
      expect((yield* Fiber.join(cancelled)).reason).toBe("cancelled");
    }).pipe(Effect.scoped),
  );

  it.effect("refuses a host that could pass for an option", () =>
    Effect.gen(function* () {
      const { runs, service } = yield* signIn("", 0);
      const refused = yield* Effect.flip(service.start({ ...github, host: "--with-token" }));
      expect(refused.reason).toBe("unsupported");
      expect(runs).toEqual([]);
    }).pipe(Effect.scoped),
  );
});
