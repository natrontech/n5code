import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { findNestedIcon, gitLabProjectOf } from "./repositoryIcon.ts";

describe("gitLabProjectOf", () => {
  const origin = (url: string) =>
    `[core]\n\tbare = false\n[remote "upstream"]\n\turl = https://gitlab.com/else/where.git\n[remote "origin"]\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n\turl = ${url}\n[branch "main"]\n`;

  it("reads the project from every way to write the origin", () => {
    expect(gitLabProjectOf(origin("git@gitlab.com:group/sub/app.git"))).toBe("group/sub/app");
    expect(gitLabProjectOf(origin("https://gitlab.com/group/app"))).toBe("group/app");
    expect(gitLabProjectOf(origin("https://ci:secret@gitlab.com/group/app.git/"))).toBe(
      "group/app",
    );
    expect(gitLabProjectOf(origin("ssh://git@gitlab.com/group/app.git"))).toBe("group/app");
  });

  it("asks no other host", () => {
    expect(gitLabProjectOf(origin("git@github.com:group/app.git"))).toBeNull();
    expect(gitLabProjectOf(origin("https://gitlab.com.example.org/group/app.git"))).toBeNull();
    expect(gitLabProjectOf("[core]\n")).toBeNull();
  });
});

it.layer(NodeServices.layer)("findNestedIcon", (it) => {
  it.effect("takes the favicon nearest to the top and skips dependencies", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "n5-nested-icon-" });
      const write = (file: string) =>
        fileSystem
          .makeDirectory(path.dirname(path.join(root, file)), { recursive: true })
          .pipe(Effect.andThen(fileSystem.writeFileString(path.join(root, file), "icon")));
      yield* write("Makefile");
      yield* write("node_modules/favicon.svg");
      expect(yield* findNestedIcon(root)).toBeNull();
      yield* write("services/app/frontend/static/favicon.svg");
      expect(yield* findNestedIcon(root)).toBe(
        path.join(root, "services/app/frontend/static/favicon.svg"),
      );
      yield* write("ui/static/favicon.ico");
      yield* write("ui/static/apple-touch-icon.png");
      expect(yield* findNestedIcon(root)).toBe(path.join(root, "ui/static/apple-touch-icon.png"));
    }),
  );
});
