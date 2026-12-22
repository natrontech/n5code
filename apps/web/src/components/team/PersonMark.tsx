import { cn } from "~/lib/utils";

/** A person's initial in a circle; a dot when nobody is recorded. */
export function PersonMark(props: { readonly label: string; readonly className?: string }) {
  const initial = props.label.trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground",
        props.className,
      )}
    >
      {initial === "" ? "·" : initial}
    </span>
  );
}
