import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import type * as ProcessRunner from "../processRunner.ts";

// Natron: pictures for repositories that keep no icon at one of the well-known places.

const ICON_NAMES = ["favicon.svg", "apple-touch-icon.png", "favicon.png", "favicon.ico"];
const SKIPPED_FOLDERS = new Set(
  "node_modules vendor dist build out target coverage test tests fixtures examples".split(" "),
);
const MAX_DEPTH = 4;
// ponytail: a repository with more folders than this near its top may keep its monogram.
const MAX_FOLDERS = 400;

/** The favicon nearest to the top, as in `apps/web/static` of a repository with several apps. */
export const findNestedIcon = Effect.fn("RepositoryIcon.findNestedIcon")(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  let folders = [root];
  let left = MAX_FOLDERS;
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    const level = folders.slice(0, left);
    left -= level.length;
    const listings = yield* Effect.forEach(
      level,
      (folder) =>
        fileSystem.readDirectory(folder).pipe(
          // A file without an extension looks like a folder until it is read.
          Effect.orElseSucceed((): string[] => []),
          Effect.map((names) => ({ folder, names: names.toSorted() })),
        ),
      { concurrency: 8 },
    );
    for (const icon of ICON_NAMES) {
      const holder = listings.find(({ names }) => names.includes(icon));
      if (holder) return path.join(holder.folder, icon);
    }
    folders = listings.flatMap(({ folder, names }) =>
      names
        .filter((name) => !name.includes(".") && !SKIPPED_FOLDERS.has(name))
        .map((name) => path.join(folder, name)),
    );
  }
  return null;
});

/** `group/project` when the checkout's origin is on gitlab.com. */
export function gitLabProjectOf(gitConfig: string): string | null {
  const url = /\[remote "origin"\][^[]*?\burl\s*=\s*(\S+)/.exec(gitConfig)?.[1] ?? "";
  return /^(?:\w+:\/\/)?(?:[^@/]+@)?gitlab\.com[:/](.+?)(?:\.git)?\/?$/.exec(url)?.[1] ?? null;
}

/**
 * The picture a project has on GitLab, or null. The copy lies in the clone's own `.git` folder,
 * where no commit holds it and it goes with the clone.
 * ponytail: gitlab.com only. Other hosts need the token guard of `GitLabCli`.
 */
export const readGitLabAvatar = Effect.fn("RepositoryIcon.readGitLabAvatar")(function* (
  runner: ProcessRunner.ProcessRunner["Service"],
  environment: NodeJS.ProcessEnv,
  root: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const gitConfig = yield* fileSystem
    .readFileString(path.join(root, ".git", "config"))
    .pipe(Effect.orElseSucceed(() => ""));
  const project = gitLabProjectOf(gitConfig);
  // With another default host, a token in the environment belongs to that one.
  if (project === null || (environment.GITLAB_HOST ?? "gitlab.com") !== "gitlab.com") return null;
  // Browsers go by the bytes, so a JPEG shows under this name too.
  const file = path.join(root, ".git", "n5-avatar.png");
  const chunks: Uint8Array[] = [];
  const read = yield* runner
    .run({
      command: "glab",
      args: ["api", `projects/${encodeURIComponent(project)}/avatar`, "--hostname", "gitlab.com"],
      cwd: root,
      timeout: "10 seconds",
      maxOutputBytes: 1024 * 1024,
      onStdoutChunk: (chunk) => chunks.push(chunk),
    })
    .pipe(
      Effect.map((result) => result.code === 0 && chunks.length > 0),
      Effect.orElseSucceed(() => false),
    );
  if (read) yield* fileSystem.writeFile(file, Buffer.concat(chunks)).pipe(Effect.ignore);
  // Without a network the last copy still counts.
  return (yield* fileSystem.exists(file).pipe(Effect.orElseSucceed(() => false))) ? file : null;
});
