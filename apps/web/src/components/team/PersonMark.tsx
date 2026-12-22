import { cn } from "~/lib/utils";
import { usePersonPicture } from "~/state/n5";
import { initialsOf } from "./teamPeople";

/** Gives each name its own hue, so a person looks the same everywhere, in light and dark. */
function colorsOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return {
    backgroundColor: `color-mix(in oklab, oklch(0.65 0.13 ${hash}) 42%, var(--background))`,
    color: `color-mix(in oklab, oklch(0.6 0.13 ${hash}) 55%, var(--foreground))`,
  };
}

/**
 * A person's picture, or their initials in a circle of their colour; a grey dot when unknown.
 * `small` is for a line of text: two letters don't fit there, so it shows the first.
 */
export function PersonMark(props: {
  readonly label: string;
  readonly small?: boolean;
  readonly className?: string;
}) {
  const name = props.label.trim();
  const picture = usePersonPicture(name);
  const initials = initialsOf(name) || "·";
  const size = props.small ? "size-4" : "size-6";
  if (picture !== undefined) {
    return (
      <img
        src={picture}
        alt=""
        draggable={false}
        className={cn("shrink-0 rounded-full object-cover", size, props.className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-3xs font-medium",
        size,
        name === "" && "bg-muted text-muted-foreground",
        props.className,
      )}
      style={name === "" ? undefined : colorsOf(name)}
    >
      {props.small ? initials.charAt(0) : initials}
    </span>
  );
}
