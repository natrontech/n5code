import { useGT } from "gt-react";
import { SquarePenIcon } from "lucide-react";
import type { MouseEvent as ReactMouseEvent } from "react";

import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** Natron: the sidebar's one primary action, above the pages and the thread list. */
export function SidebarNewThreadButton(props: {
  readonly disabled: boolean;
  readonly shortcutLabel: string | null | undefined;
  readonly inProjectShortcutLabel: string | null | undefined;
  readonly showInProjectHint: boolean;
  readonly onClick: (event: ReactMouseEvent) => void;
}) {
  const gt = useGT();
  const label = props.shortcutLabel
    ? gt`New thread (${{ shortcut: props.shortcutLabel }})`
    : gt`New thread`;
  const tooltip = props.showInProjectHint ? (
    <span className="flex flex-col gap-0.5">
      <span>{label}</span>
      <span className="text-muted-foreground">
        {props.inProjectShortcutLabel
          ? gt`New thread in current project: Shift+click (${{ shortcut: props.inProjectShortcutLabel }})`
          : gt`New thread in current project: Shift+click`}
      </span>
    </span>
  ) : (
    label
  );
  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size="sm"
          // Same inset and gap as the page links below, so icons and names line up.
          className="w-full justify-start gap-[var(--sidebar-control-gap)] px-[calc(var(--sidebar-row-content-inset)-1px)] pointer-coarse:h-11 [&_svg]:mx-0"
          disabled={props.disabled}
          onClick={props.onClick}
        />
      }
      label={tooltip}
    >
      <SquarePenIcon />
      {gt`New thread`}
      {props.shortcutLabel ? (
        <Kbd
          aria-hidden
          className="max-sm:hidden ms-auto bg-transparent text-primary-foreground/80"
        >
          {props.shortcutLabel}
        </Kbd>
      ) : null}
    </SharedTooltipTrigger>
  );
}
