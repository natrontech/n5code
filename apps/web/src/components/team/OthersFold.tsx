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

export function usePullRequestOthersFold(): OthersFold {
  const [open, setOpen] = useLocalStorage("t3code.othersOpen.pull-requests", false, Schema.Boolean);
  return { open, toggle: () => setOpen(!open) };
}

const OpenTrackers = Schema.Array(Schema.String);
const NO_TRACKERS: typeof OpenTrackers.Type = [];

/** Issues are listed per tracker, and each tracker folds on its own. */
export function useIssueOthersFolds(): (trackerKey: string) => OthersFold {
  const [openTrackers, setOpenTrackers] = useLocalStorage(
    "t3code.othersOpen.issueTrackers",
    NO_TRACKERS,
    OpenTrackers,
  );
  return (trackerKey) => ({
    open: openTrackers.includes(trackerKey),
    toggle: () =>
      setOpenTrackers((current) =>
        current.includes(trackerKey)
          ? current.filter((key) => key !== trackerKey)
          : [...current, trackerKey],
      ),
  });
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
