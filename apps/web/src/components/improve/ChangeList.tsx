import type { ChangeGroup } from "./changes";

/** Natron: what a release changes, new things first: the title, and beside it what it means. */
export function ChangeList({ groups }: { readonly groups: ReadonlyArray<ChangeGroup> }) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ heading, changes }) => (
        <section key={heading} aria-label={heading || undefined}>
          {heading === "" ? null : (
            <h4 className="mb-2 text-xs/5 text-muted-foreground">{heading}</h4>
          )}
          <ul className="flex flex-col gap-3">
            {changes.map(({ title, text }) => (
              <li
                key={title}
                className="grid gap-x-6 gap-y-0.5 text-sm/5 text-pretty wrap-anywhere @xl:grid-cols-[14rem_minmax(0,1fr)]"
              >
                <span className="font-medium">{title}</span>
                <span className="text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
