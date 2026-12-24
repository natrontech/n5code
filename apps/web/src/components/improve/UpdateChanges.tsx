import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { type ChangeGroup, firstChanges } from "./changes";

/** So many titles fit into the popup without scrolling. */
const SHOWN = 6;
/** So few changes that each has room for its text. */
const WITH_TEXT = 3;

/** Natron: what an update brings, short enough for a popup. The page "Improve" has all of it. */
export function UpdateChanges({ groups }: { readonly groups: ReadonlyArray<ChangeGroup> }) {
  const gt = useGT();
  const count = groups.reduce((sum, { changes }) => sum + changes.length, 0);
  const withText = count <= WITH_TEXT;
  return (
    <div className="flex w-72 max-w-full flex-col gap-3">
      {firstChanges(groups, SHOWN).map(({ heading, changes }) => (
        <section key={heading} aria-label={heading || undefined}>
          {heading === "" ? null : (
            <h3 className="mb-1 text-xs/4 text-muted-foreground">{heading}</h3>
          )}
          <ul className="flex flex-col gap-1.5">
            {changes.map(({ title, text }) => (
              <li key={title} className="text-xs/4.5 text-pretty wrap-anywhere">
                {title}
                {withText ? <p className="mt-0.5 text-muted-foreground">{text}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {withText ? null : (
        <Link
          to="/improve"
          className="self-start rounded-sm text-xs/5 text-muted-foreground underline-offset-2 outline-none transition-colors hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {gt`See all ${{ count }} changes`}
        </Link>
      )}
    </div>
  );
}
