import { StartTruncatedPath } from "./StartTruncatedPath";

/** Natron: the file's whole name, then its folder, which moves below when both don't fit. */
export function CommitFilePath({ path }: { path: string }) {
  const name = path.slice(path.lastIndexOf("/", path.length - 2) + 1);
  const folder = path.slice(0, -name.length).replace(/\/$/, "");
  return (
    <span dir="ltr" className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
      <span className="min-w-0 wrap-anywhere">{name}</span>
      {folder ? (
        <StartTruncatedPath path={folder} className="max-w-full text-xs text-muted-foreground" />
      ) : null}
    </span>
  );
}
