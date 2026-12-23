import { useMessages } from "gt-react";
import * as Schema from "effect/Schema";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { GROUP_LABELS } from "../pullRequest/pullRequestList.logic";
import { Button } from "../ui/button";

// Natron: a repository's lists hold everyone's work. What isn't this person's starts folded.

export interface OthersFold {
  readonly open: boolean;
  readonly toggle: () => void;
}

export function useOthersFold(page: "pull-requests" | "issues"): OthersFold {
  const [open, setOpen] = useLocalStorage(`t3code.othersOpen.${page}`, false, Schema.Boolean);
  return { open, toggle: () => setOpen(!open) };
}

export function OthersToggle(props: {
  readonly fold: OthersFold;
  readonly count: number;
  /** The host has more than the page has loaded. */
  readonly more: boolean;
}) {
  const resolve = useMessages();
  const Chevron = props.fold.open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <Button
      size="sm"
      variant="ghost-muted"
      className="w-full justify-start"
      aria-expanded={props.fold.open}
      onClick={props.fold.toggle}
    >
      <Chevron aria-hidden />
      {resolve(GROUP_LABELS.others)}
      <span className="font-normal tabular-nums">
        {props.count}
        {props.more ? "+" : null}
      </span>
    </Button>
  );
}
