import { useGT } from "gt-react";
import { SquarePenIcon } from "lucide-react";
import type { MouseEvent as ReactMouseEvent } from "react";

import { Button } from "../ui/button";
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
          className="w-full justify-start pointer-coarse:h-11 [&_svg]:ms-0 [&_svg]:me-0.5"
          disabled={props.disabled}
          onClick={props.onClick}
        />
      }
      label={tooltip}
    >
      <SquarePenIcon />
      {gt`New thread`}
      {props.shortcutLabel ? (
        <kbd
          aria-hidden
          className="ms-auto font-sans text-xs text-primary-foreground/80 max-sm:hidden"
        >
          {props.shortcutLabel}
        </kbd>
      ) : null}
    </SharedTooltipTrigger>
  );
}
