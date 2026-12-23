import { useGT } from "gt-react";
import { type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";

/** The first lines of a list, and a line that brings the rest. */
export function FoldedLines(props: {
  readonly lines: readonly ReactNode[];
  readonly first: number;
  /** Aligns the last line with threads listed under a person. */
  readonly indented?: boolean;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const { lines, first } = props;
  const more = lines.length - first;
  // Hiding one line behind another saves nothing.
  if (more <= 1) return lines;
  return (
    <>
      {open ? lines : lines.slice(0, first)}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          "block w-full cursor-pointer px-3 py-2.5 text-start text-xs text-muted-foreground outline-none hover:bg-accent/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          props.indented && "py-1.5 ps-12",
        )}
      >
        {open ? gt`Show less` : gt`Show ${{ count: more }} more`}
      </button>
    </>
  );
}
