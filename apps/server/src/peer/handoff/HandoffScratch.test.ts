import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Tar from "tar";

import * as HandoffScratch from "./HandoffScratch.ts";

/** A scratch root with a thread's folder in it, and an empty folder to unpack into. */
const setup = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();
  const folder = path.join(root, "thread");
  const target = yield* fs.makeTempDirectoryScoped();
  const out = yield* fs.makeTempDirectoryScoped();
  yield* fs.makeDirectory(path.join(folder, "notes"), { recursive: true });
  yield* fs.writeFileString(path.join(folder, "notes", "plan.md"), "the plan");
  return { fs, path, root, folder, target, out };
});

it.layer(NodeServices.layer)("moving a No project folder", (it) => {
  it.effect("brings the files over and leaves secrets behind", () =>
    Effect.gen(function* () {
      const { fs, path, root, folder, target, out } = yield* setup;
      yield* fs.writeFileString(path.join(folder, ".env"), "SECRET=1");
      const { bundlePath } = yield* HandoffScratch.pack(root, folder, out);
      yield* HandoffScratch.unpack(bundlePath, target);
      expect(yield* fs.readFileString(path.join(target, "notes", "plan.md"))).toBe("the plan");
      expect(yield* fs.readDirectory(target)).toEqual(["notes"]);
    }),
  );

  it.effect("refuses an archive that is compressed, holds a link or leaves the folder", () =>
    Effect.gen(function* () {
      const { fs, path, root, folder, target, out } = yield* setup;
      yield* fs.writeFileString(path.join(root, "outside.txt"), "outside");
      yield* fs.symlink(path.join(root, "outside.txt"), path.join(folder, "link"));
      const base = { cwd: folder, noDirRecurse: true, preservePaths: true };
      const archives = [
        { options: { ...base, gzip: true }, paths: ["./", "./notes/plan.md"] },
        { options: base, paths: ["./", "./link"] },
        { options: base, paths: ["./", "../outside.txt"] },
      ];
      for (const [index, { options, paths }] of archives.entries()) {
        const file = path.join(out, `${index}.tar`);
        yield* Effect.promise(() => Tar.create({ ...options, file }, paths));
        const failure = yield* HandoffScratch.unpack(file, target).pipe(Effect.flip);
        expect(failure.message).toBe("The No project folder could not be unpacked safely.");
      }
      expect(yield* fs.readDirectory(target)).toEqual([]);
    }),
  );
});
