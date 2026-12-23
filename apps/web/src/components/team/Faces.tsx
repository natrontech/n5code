import { cn } from "~/lib/utils";
import { PersonMark } from "./PersonMark";

const SHOWN = 5;

/** The first few people as overlapping circles, and how many more there are. */
export function Faces(props: { readonly names: readonly string[]; readonly className?: string }) {
  const { names } = props;
  const more = names.length - SHOWN;
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center", props.className)}>
      <span className="flex -space-x-0.5">
        {names.slice(0, SHOWN).map((name) => (
          <PersonMark key={name} label={name} className="ring-2 ring-card" />
        ))}
      </span>
      {more > 0 ? (
        <span className="ps-1.5 text-xs text-muted-foreground tabular-nums">{`+${more}`}</span>
      ) : null}
    </span>
  );
}
