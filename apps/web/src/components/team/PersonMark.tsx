import type { CSSProperties } from "react";

import { cn } from "~/lib/utils";

/** Gives each name its own hue, so a person looks the same everywhere. */
function hueOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return hash;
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
        name === ""
          ? "bg-muted text-muted-foreground"
          : "bg-[oklch(0.91_0.05_var(--person-hue))] text-[oklch(0.42_0.1_var(--person-hue))] dark:bg-[oklch(0.36_0.06_var(--person-hue))] dark:text-[oklch(0.88_0.06_var(--person-hue))]",
        props.className,
      )}
      style={{ "--person-hue": hueOf(name) } as CSSProperties}
    >
      {initial === "" ? "·" : initial}
    </span>
  );
}
