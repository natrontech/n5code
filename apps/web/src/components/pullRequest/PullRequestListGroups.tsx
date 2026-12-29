import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestAction } from "@t3tools/contracts/pullRequest";
import { type EnvironmentPullRequestEntry } from "@t3tools/client-runtime/pull-request-list-merge";
import { T } from "gt-react";
import { useDeferredValue, type RefCallback } from "react";

import { cn } from "~/lib/utils";
import { getSourceControlPresentationForKind } from "~/sourceControlPresentation";
import { ProjectSection } from "../team/ProjectSection";
import type { ProjectFolds, ProjectSection as Section } from "../team/projectSections";
import { pullRequestOwner, type WorkOwners } from "../team/workOwners";
import { pullRequestEntryKey, scorePullRequestMatch } from "./pullRequestList.logic";
import { PullRequestRow, type PullRequestRowTarget } from "./PullRequestRow";
import {
  PullRequestSpeedModeProvider,
  type PullRequestSpeedActionResult,
} from "./PullRequestSpeedActions";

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

function PullRequestHostIcon(props: Pick<EnvironmentPullRequestEntry, "provider">) {
  const { Icon, providerName } = getSourceControlPresentationForKind(props.provider);
  return <Icon aria-label={providerName} className="size-3 shrink-0 text-muted-foreground" />;
}

export function PullRequestListGroups({
  sections,
  folds,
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
  sections: ReadonlyArray<Section<EnvironmentPullRequestEntry>>;
  /** Null where the list is already narrowed, so everything in it shows. */
  folds: ProjectFolds | null;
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
  // Every row mounts tooltips and actions; painting a first screenful before the rest keeps
  // opening the page from blocking on the whole list.
  const shownSections = useDeferredValue(sections, firstPaintGroups(sections));
  return (
    <PullRequestSpeedModeProvider>
      <div className={cn("space-y-3", sweepingKeys.size > 0 && "**:pointer-events-none")}>
        {folds !== null && !sections.some((section) => section.concerns) ? (
          <p className="px-3 text-sm text-muted-foreground">
            <T>None of these is yours or waits for your review.</T>
          </p>
        ) : null}
        {shownSections.map((section) => (
          <ProjectSection
            key={section.key}
            section={section}
            folds={folds}
            hostIcon={
              showProvider && section.repository ? (
                <PullRequestHostIcon provider={section.repository.sample.provider} />
              ) : null
            }
            rowKeyOf={pullRequestEntryKey}
          >
            {(entry) => {
              const entryKey = pullRequestEntryKey(entry);
              const environmentLabel = environmentLabels?.get(entry.environmentId);
              return (
                <PullRequestRow
                  statsKey={entryKey}
                  statsRef={statsRef}
                  entry={entry}
                  owner={pullRequestOwner(owners, entry)}
                  showProjectTitle={section.repository === null}
                  showProvider={showProvider && section.repository === null}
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
              );
            }}
          </ProjectSection>
        ))}
      </div>
    </PullRequestSpeedModeProvider>
  );
}
