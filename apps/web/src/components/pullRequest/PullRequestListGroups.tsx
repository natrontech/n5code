import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestAction } from "@t3tools/contracts/pullRequest";
import { type EnvironmentPullRequestEntry } from "@t3tools/client-runtime/pull-request-list-merge";
import { EyeIcon, LayersIcon, PenLineIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { T, useMessages } from "gt-react";
import { Fragment, useDeferredValue, type RefCallback } from "react";

import { cn } from "~/lib/utils";
import { type OthersFold, OthersToggle } from "../team/OthersFold";
import { pullRequestOwner, type WorkOwners } from "../team/workOwners";
import { Separator } from "../ui/separator";
import {
  pullRequestEntryKey,
  scorePullRequestMatch,
  type PullRequestGroup,
} from "./pullRequestList.logic";
import { PullRequestRow, type PullRequestRowTarget } from "./PullRequestRow";
import {
  PullRequestSpeedModeProvider,
  type PullRequestSpeedActionResult,
} from "./PullRequestSpeedActions";

const GROUP_ICONS: Record<string, LucideIcon> = {
  authored: PenLineIcon,
  reviewRequested: EyeIcon,
  team: UsersIcon,
  others: UsersIcon,
};

const MATCHED_ELSEWHERE_SCORE = 10;
const FIRST_PAINT_ROWS = 24;

function firstPaintGroups<Group extends { entries: ReadonlyArray<unknown> }>(
  groups: ReadonlyArray<Group>,
): ReadonlyArray<Group> {
  let left = FIRST_PAINT_ROWS;
  return groups.flatMap((group) => {
    const entries = group.entries.slice(0, left);
    left -= entries.length;
    return entries.length === 0 && group.entries.length > 0 ? [] : [{ ...group, entries }];
  });
}

function PullRequestGroupHeader({
  group,
  count,
}: {
  group: { key: string; label: string };
  count: number;
}) {
  const resolve = useMessages();
  const Icon = GROUP_ICONS[group.key] ?? LayersIcon;
  return (
    <div className="flex items-center gap-2 px-3 pb-1 text-xs font-medium text-muted-foreground/70">
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <h2 className="shrink-0">{resolve(group.label)}</h2>
      <span className="shrink-0 tabular-nums text-muted-foreground/50">{count}</span>
      <Separator className="min-w-2 flex-1" />
    </div>
  );
}

export function PullRequestListGroups({
  groups: allGroups,
  othersFold,
  moreOthers,
  owners,
  environmentLabels,
  query,
  selected,
  showProvider,
  statsRef,
  onSelect,
  onIntent,
  hostActionsOf,
  onActed,
  closingKeys,
  sweepingKeys,
  onCloseSweepStart,
}: {
  groups: ReadonlyArray<PullRequestGroup<EnvironmentPullRequestEntry>>;
  /** Null where the list is already narrowed, so everything in it shows. */
  othersFold: OthersFold | null;
  moreOthers: boolean;
  owners: WorkOwners;
  /** Only when rows come from more than one server, so each says which. */
  environmentLabels: ReadonlyMap<EnvironmentId, string> | null;
  query: string;
  selected: {
    readonly environmentId: string | undefined;
    readonly repository: string;
    readonly host: string | undefined;
    readonly number: number;
  } | null;
  showProvider: boolean;
  statsRef: RefCallback<HTMLDivElement>;
  onSelect: (entry: PullRequestRowTarget) => void;
  onIntent: (entry: PullRequestRowTarget | null) => void;
  hostActionsOf: (entry: EnvironmentPullRequestEntry) => ReadonlySet<PullRequestAction>;
  onActed: (result: PullRequestSpeedActionResult) => void;
  closingKeys: ReadonlySet<string>;
  sweepingKeys: ReadonlySet<string>;
  onCloseSweepStart: (entry: EnvironmentPullRequestEntry, event: PointerEvent) => void;
}) {
  const others = othersFold === null ? undefined : allGroups.find(({ key }) => key === "others");
  const groups = allGroups.map((group) =>
    group === others && !othersFold?.open ? { ...group, entries: [] } : group,
  );
  // Every row mounts tooltips and actions; painting a first screenful before the rest keeps
  // opening the page from blocking on the whole list.
  const shownGroups = useDeferredValue(groups, firstPaintGroups(groups));
  const counts = new Map(allGroups.map((group) => [group.key, group.entries.length]));
  return (
    <PullRequestSpeedModeProvider>
      <div className={cn("space-y-3", sweepingKeys.size > 0 && "**:pointer-events-none")}>
        {others !== undefined && allGroups.length === 1 ? (
          <p className="px-3 text-sm text-muted-foreground">
            <T>None of these is yours or waits for your review.</T>
          </p>
        ) : null}
        {shownGroups.map((group) => (
          <div key={group.key}>
            {othersFold !== null && group.key === "others" ? (
              <OthersToggle
                fold={othersFold}
                count={counts.get(group.key) ?? group.entries.length}
                more={moreOthers}
              />
            ) : group.label ? (
              <PullRequestGroupHeader
                group={group}
                count={counts.get(group.key) ?? group.entries.length}
              />
            ) : null}
            {group.entries.map((entry, index) => {
              const entryKey = pullRequestEntryKey(entry);
              const environmentLabel = environmentLabels?.get(entry.environmentId);
              return (
                <Fragment key={entryKey}>
                  {index > 0 ? <Separator /> : null}
                  <PullRequestRow
                    statsKey={entryKey}
                    statsRef={statsRef}
                    entry={entry}
                    owner={pullRequestOwner(owners, entry)}
                    showProjectTitle
                    showProvider={showProvider}
                    {...(environmentLabel !== undefined ? { environmentLabel } : {})}
                    matchedElsewhere={
                      query.length > 0 &&
                      scorePullRequestMatch(entry, query) <= MATCHED_ELSEWHERE_SCORE
                    }
                    selected={
                      selected?.environmentId === entry.environmentId &&
                      selected.repository === entry.repository &&
                      selected.host?.toLowerCase() === entry.host.toLowerCase() &&
                      selected.number === entry.number
                    }
                    onSelect={onSelect}
                    onIntent={onIntent}
                    hostActions={hostActionsOf(entry)}
                    onActed={onActed}
                    closing={closingKeys.has(entryKey)}
                    sweeping={sweepingKeys.has(entryKey)}
                    onCloseSweepStart={onCloseSweepStart}
                  />
                </Fragment>
              );
            })}
          </div>
        ))}
      </div>
    </PullRequestSpeedModeProvider>
  );
}
