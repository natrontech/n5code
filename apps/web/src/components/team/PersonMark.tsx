import { cn } from "~/lib/utils";

/** Gives each name its own hue, so a person looks the same everywhere, in light and dark. */
function colorsOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return {
    backgroundColor: `color-mix(in oklab, oklch(0.65 0.13 ${hash}) 42%, var(--background))`,
    color: `color-mix(in oklab, oklch(0.6 0.13 ${hash}) 55%, var(--foreground))`,
  };
}

/** A person's initial in a circle of their colour; a grey dot when nobody is recorded. */
export function PersonMark(props: { readonly label: string; readonly className?: string }) {
  const name = props.label.trim();
  const initial = name.charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium",
        name === "" && "bg-muted text-muted-foreground",
        props.className,
      )}
      style={name === "" ? undefined : colorsOf(name)}
    >
      {initial === "" ? "·" : initial}
    </span>
  );
}
