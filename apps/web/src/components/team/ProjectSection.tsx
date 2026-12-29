import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { useMessages } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { ProjectFavicon } from "../ProjectFavicon";
import { GROUP_LABELS } from "../pullRequest/pullRequestList.logic";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import type { ProjectFolds, ProjectSection as Section } from "./projectSections";

function Chevron(props: { readonly open: boolean }) {
  return props.open ? <ChevronDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />;
}

function Count(props: { readonly count: number; readonly more: boolean }) {
  return (
    <span className="shrink-0 font-normal text-muted-foreground tabular-nums">
      {props.count}
      {props.more ? "+" : null}
    </span>
  );
}

/** One project of a list: its heading, its rows, and "Others" folded behind a line of their own. */
export function ProjectSection<Row>({
  section,
  folds,
  hostIcon,
  rowKeyOf,
  children,
}: {
  section: Section<Row>;
  /** Null where nothing folds. */
  folds: ProjectFolds | null;
  /** Only where the list spans several hosts, so the heading says which one this is. */
  hostIcon: ReactNode;
  rowKeyOf: (row: Row) => string;
  children: (row: Row) => ReactNode;
}) {
  const resolve = useMessages();
  const { group, others, repository } = section;
  const heading = (
    <>
      {folds === null ? null : <Chevron open={section.open} />}
      {group === null ? null : (
        <ProjectFavicon
          project={group.representative}
          fallbackProjects={groupIconFallbacks(
            group.members.map(({ project }) => project),
            group.representative,
          )}
          monogramTitle={section.name}
          className="size-4"
          defer
        />
      )}
      <span dir="auto" className="min-w-0 truncate">
        {section.name}
      </span>
      {hostIcon}
      {repository !== null && repository.name !== section.name ? (
        <span
          dir="ltr"
          className="min-w-0 shrink-[99] truncate font-normal text-muted-foreground text-xs"
        >
          {repository.name}
        </span>
      ) : null}
      <Count count={section.count} more={section.more} />
    </>
  );
  const rows = (entries: ReadonlyArray<Row>) =>
    entries.map((row, index) => (
      <Fragment key={rowKeyOf(row)}>
        {index > 0 ? <Separator /> : null}
        {children(row)}
      </Fragment>
    ));
  const ownCount = section.count - (others?.count ?? 0);
  return (
    <section>
      <h2>
        {folds === null ? (
          <span className="flex h-8 items-center gap-1.5 px-2.5 font-medium text-base sm:h-7 sm:text-sm">
            {heading}
          </span>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="w-full justify-start"
            aria-expanded={section.open}
            onClick={() => folds.setOpen(section.key, !section.open)}
          >
            {heading}
          </Button>
        )}
      </h2>
      {rows(section.entries.slice(0, ownCount))}
      {folds !== null && section.open && others !== null ? (
        <Button
          size="sm"
          variant="ghost-muted"
          className="w-full justify-start"
          aria-expanded={others.open}
          onClick={() => folds.setOpen(others.key, !others.open)}
        >
          <Chevron open={others.open} />
          {resolve(GROUP_LABELS.others)}
          <Count count={others.count} more={section.more} />
        </Button>
      ) : null}
      {rows(section.entries.slice(ownCount))}
    </section>
  );
}
